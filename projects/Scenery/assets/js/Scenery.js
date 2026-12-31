// ---------------------------------------------------------------------------
// Scenery - brings the painted layers to life: the camera, and everything that moves
// (lanterns, fog, water, light, the figure on the terrace). The layers themselves are
// painted in scene.js.
// ---------------------------------------------------------------------------
import { clamp, lerp, smoothstep } from "./paint.js";
import { SCENE, MOON, LANTERN, ON_TERRACE, drawMoon, paintScene } from "./scene.js";
import { createFireworks } from "./fireworks.js";
import { createSharpener } from "./sharpen.js";

const MAX_FRAME_TIME = 0.05;            // s; stops everything jumping after a hidden tab

// Camera
const VIEW_HEIGHT = 1030;               // units visible from top to bottom
const VIEW_WIDTH_MAX = 2200;            // very wide screens zoom in instead of showing the scene's ends
const PARALLAX = { x: 58, y: 20 };      // units the nearest layer moves when looking all the way to a side
const LOOK_SPEED = 2.6;                 // how quickly the camera follows the pointer
const IDLE_LOOK = 0.45;                 // how far it sways by itself
const PAN_START = 0.14;                 // where a narrow screen starts (-1 = left end, 1 = right end)
const PAN_IDLE_TIME = 100;              // seconds a narrow screen takes to wander across and back
const PAN_FIREWORKS = -0.45;            // where it turns to watch a fireworks show
const PAN_LOOK = 0.8;                   // parallax while panning
const MOVE_SPEED = 11;                  // how quickly the camera follows a drag or a zoom
const KEY_STEP = 0.16;                  // how far an arrow key moves it, as a share of what can be seen
const ZOOM_MAX = 3;
const ZOOM_STEP = 1.5;                  // one press of a zoom button or key
const WHEEL_ZOOM = 0.0016;              // per px the wheel turns...
const PINCH_ZOOM = 0.012;               // ...and for pinching on a trackpad, which counts as a wheel
const WHEEL_LINE = 32;                  // px, for mice that count in lines
const TAP_TOLERANCE = 10;               // px a finger can drift and still count as a tap
const INTRO_TIME = 5;                   // seconds of moving back out of the scene at the start
const INTRO_ZOOM = 0.55;

// Lanterns
const LANTERN_COUNT = 34;
const LANTERN_LIMIT = 90;               // including the visitor's; ones burning out don't count
const LANTERN_SIZE = { min: 7, max: 84 };       // units tall, from far to near
const LANTERN_SPEED = { min: 3, max: 15 };      // units per second, from far to near
const LANTERN_FADE = 1.2;               // seconds to light up
// Past the limit, the visitor's oldest lantern burns out: its light dies down first, then the paper
// fades while it shrinks into the distance. Slow enough that nobody sees it go.
const LANTERN_LEAVE_TIME = 7;           // seconds
const LANTERN_LEAVE_SIZE = 0.6;         // how small it gets
const NEAR_LANTERNS = [                 // the big ones are placed by hand, the rest is up to chance
    { x: 470, y: 262, depth: 0.9 }, { x: 212, y: 60, depth: 0.7 }, { x: 1512, y: 520, depth: 0.78 },
    { x: 1000, y: 506, depth: 0.62 }, { x: 742, y: 350, depth: 0.5 }, { x: 1018, y: 318, depth: 0.5 },
    { x: 614, y: 462, depth: 0.48 }, { x: 880, y: 222, depth: 0.45 }, { x: 330, y: 720, depth: 0.74 }
];

// New Year 2027, by the visitor's own clock, so everyone sees it at their own midnight. Until then
// there are no fireworks and no button for them. At midnight a show starts that goes on for the
// whole day. After it, the button is there, and fireworks go off occasionally on the days of the
// site's New Year theme.
const SHOW_START = new Date(2027, 0, 1).getTime();      // months count from 0
const SHOW_END = new Date(2027, 0, 2).getTime();
const isNewYear = date => (date.getMonth() === 11 && date.getDate() === 31)
    || (date.getMonth() === 0 && date.getDate() <= 3);

// To see another moment, open the page on a local server with a time at the end:
// Scenery.html?clock=2026-12-31T23:59:50. Does nothing on the live site.
const previewTime = ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? Date.parse(new URLSearchParams(window.location.search).get("clock")) : NaN;
const clockShift = Number.isNaN(previewTime) ? 0 : previewTime - Date.now();
const getNow = () => Date.now() + clockShift;

const random = (min, max) => min + Math.random() * (max - min);

const frame = document.getElementById("scenery-frame");
const canvas = document.getElementById("scenery-canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const touchScreen = window.matchMedia("(hover: none) and (pointer: coarse)");

// ===== CAMERA =====
// x and y: how far its middle is from the middle of the scene, in units. It always moves towards
// its goal. Zoom is kept as closeness = 1 / zoom: moving that and x, y by the same share keeps the
// spot under the pointer still.
const camera = {
    look: { x: 0, y: 0 }, target: null, dolly: 0,
    x: 0, y: 0, closeness: 1,
    goal: { x: 0, y: 0, zoom: 1 },
    isWandering: true,                  // narrow screens wander across until they are touched
    isMoving: false
};
const view = { width: 0, height: 0, scale: 1, quality: 1 };

function resize() {
    const { clientWidth, clientHeight } = frame;
    if (!clientWidth || !clientHeight) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, touchScreen.matches ? 2 : 1.5) * view.quality;
    canvas.width = Math.round(clientWidth * pixelRatio);
    canvas.height = Math.round(clientHeight * pixelRatio);
    view.width = canvas.width;
    view.height = canvas.height;
    view.scale = Math.max(canvas.height / VIEW_HEIGHT, canvas.width / VIEW_WIDTH_MAX);
    aim(camera.goal);
}

// A narrow screen shows only part of the scene, so there it can be moved sideways without zooming.
const isNarrow = () => view.width / view.scale < SCENE.width * 0.7;

// How far the camera can move to every side at this zoom.
function getRange(zoom) {
    const width = view.width / view.scale;
    const height = view.height / view.scale;
    return {
        x: ((isNarrow() ? SCENE.width : width) - width / zoom) / 2,
        y: (height - height / zoom) / 2
    };
}

function aim({ x = camera.goal.x, y = camera.goal.y, zoom = camera.goal.zoom }) {
    const limited = clamp(zoom, 1, ZOOM_MAX);
    const range = getRange(limited);
    camera.goal = { x: clamp(x, -range.x, range.x), y: clamp(y, -range.y, range.y), zoom: limited };
    frame.classList.toggle("is-zoomed", limited > 1.01);
    showZoom(limited);
}

// How far a point of the screen is from its middle, in units at zoom 1.
function fromMiddle(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return {
        x: ((clientX - box.left) / box.width - 0.5) * view.width / view.scale,
        y: ((clientY - box.top) / box.height - 0.5) * view.height / view.scale
    };
}

// Zooms, keeping what is under this point of the screen in place (its middle, if none is given).
function zoomTo(zoom, clientX, clientY) {
    const point = clientX === undefined ? { x: 0, y: 0 } : fromMiddle(clientX, clientY);
    const { x, y, zoom: before } = camera.goal;
    const after = clamp(zoom, 1, ZOOM_MAX);
    camera.isWandering = false;
    aim({ x: x + point.x * (1 / before - 1 / after), y: y + point.y * (1 / before - 1 / after), zoom: after });
}

// Where the camera's middle is for something at this depth, and how much that is zoomed in.
function getPlacement(depth) {
    const dolly = 1 + camera.dolly * (0.04 + depth * 0.4);
    return {
        x: SCENE.width / 2 + camera.x + camera.look.x * PARALLAX.x * depth * camera.closeness,
        y: SCENE.height / 2 + camera.y + camera.look.y * PARALLAX.y * depth * camera.closeness,
        scale: view.scale * dolly / camera.closeness
    };
}

// The area that can be seen at this depth.
function getSeen(depth) {
    const { x, y, scale } = getPlacement(depth);
    const [halfWidth, halfHeight] = [view.width / scale / 2, view.height / scale / 2];
    return { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight };
}

// From here on, drawing uses scene units at the given depth.
function enterDepth(depth) {
    const { x, y, scale } = getPlacement(depth);
    ctx.setTransform(scale, 0, 0, scale, view.width / 2 - x * scale, view.height / 2 - y * scale);
}

function toScene(clientX, clientY, depth) {
    const box = canvas.getBoundingClientRect();
    const { x, y, scale } = getPlacement(depth);
    return {
        x: ((clientX - box.left) / box.width * view.width - view.width / 2) / scale + x,
        y: ((clientY - box.top) / box.height * view.height - view.height / 2) / scale + y
    };
}

function updateCamera(elapsed, time) {
    const isCalm = reducedMotion.matches;
    const { goal } = camera;
    if (isNarrow() && camera.isWandering) {
        const wander = isCalm ? 0 : time / PAN_IDLE_TIME * Math.PI * 2;
        goal.x = camera.x = Math.sin(Math.asin(PAN_START) - wander) * getRange(1).x;
    }
    const share = 1 - Math.exp(-MOVE_SPEED * elapsed);
    const steps = [goal.x - camera.x, goal.y - camera.y, 1 / goal.zoom - camera.closeness];
    camera.isMoving = Math.hypot(steps[0], steps[1]) > 0.6 * camera.closeness || Math.abs(steps[2]) > 0.002;
    camera.x += steps[0] * share;
    camera.y += steps[1] * share;
    camera.closeness += steps[2] * share;

    const idle = isCalm ? { x: 0, y: 0 } : { x: Math.sin(time * 0.21) * IDLE_LOOK, y: Math.sin(time * 0.16 + 1) * IDLE_LOOK };
    const target = camera.target ?? idle;
    const follow = 1 - Math.exp(-LOOK_SPEED * elapsed);
    const panLook = isNarrow() ? camera.x / getRange(goal.zoom).x * PAN_LOOK : 0;
    camera.look.x = lerp(camera.look.x, clamp(target.x + panLook, -1, 1), follow);
    camera.look.y = lerp(camera.look.y, target.y, follow);
    const intro = clamp(time / INTRO_TIME);
    camera.dolly = isCalm ? 0 : INTRO_ZOOM * (1 - intro) ** 3;
}

// ===== LANTERNS =====
let lanterns = [];                      // always sorted from far to near

function addLantern({ x, y, depth, age = LANTERN_FADE, isReleased = false }) {
    lanterns.push({
        x, y, depth, age, isReleased,
        leaving: 0,                     // seconds since it started to burn out
        size: lerp(LANTERN_SIZE.min, LANTERN_SIZE.max, depth ** 1.7),
        speed: lerp(LANTERN_SPEED.min, LANTERN_SPEED.max, depth) * random(0.8, 1.2),
        drift: random(0.1, 0.45),
        phase: random(0, Math.PI * 2),
        swaySpeed: random(0.35, 0.7),
        flicker: random(5, 9)
    });
    lanterns.sort((a, b) => a.depth - b.depth);
}

function fillLanterns() {
    NEAR_LANTERNS.forEach(addLantern);
    while (lanterns.length < LANTERN_COUNT) {
        const depth = random(0.12, 0.42);
        addLantern({ x: random(480, 1080), y: random(150, 620), depth });
    }
}

function updateLanterns(elapsed) {
    const speed = reducedMotion.matches ? 0.4 : 1;
    lanterns = lanterns.filter(lantern => {
        lantern.age += elapsed;
        if (lantern.leaving) {
            lantern.leaving += elapsed;
            if (lantern.leaving > LANTERN_LEAVE_TIME) return false;
        }
        lantern.y -= lantern.speed * speed * elapsed;
        lantern.x += lantern.speed * lantern.drift * speed * elapsed;
        if (lantern.y > -lantern.size) return true;
        if (lantern.isReleased) return false;
        // Gone at the top: a new one comes up out of the fog.
        lantern.x = random(200, 1100);
        lantern.y = random(640, 860);
        lantern.age = 0;
        return true;
    });
}

function drawLantern({ paper, light }, lantern, time) {
    const { x, y, size, phase, swaySpeed, flicker, age, leaving } = lantern;
    const left = 1 - leaving / LANTERN_LEAVE_TIME;      // 1 for every lantern that isn't burning out
    const sway = Math.sin(time * swaySpeed + phase);
    const share = clamp(age / LANTERN_FADE);
    const flame = 0.86 + 0.09 * Math.sin(time * flicker + phase) + 0.05 * Math.sin(time * flicker * 2.7);
    const width = size * LANTERN.width / LANTERN.height;
    ctx.save();
    ctx.translate(x + sway * size * 0.16, y);
    ctx.rotate(sway * 0.09 + 0.05);
    const grown = (0.6 + share * 0.4) * lerp(LANTERN_LEAVE_SIZE, 1, smoothstep(0, 1, left));
    ctx.scale(grown, grown);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = share * flame * 0.7 * smoothstep(0.3, 1, left);
    ctx.drawImage(light, -size * 1.5, -size * 1.35, size * 3, size * 3);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = share * smoothstep(0, 0.75, left);
    if (size > 16) drawWishTag(size, time, phase);
    ctx.drawImage(paper, -width / 2, -size / 2, width, size);
    ctx.restore();
}

// The slip of paper with a wish on it, trailing in the wind below the lantern.
function drawWishTag(size, time, phase) {
    const swing = 0.42 + Math.sin(time * 1.1 + phase) * 0.2;
    ctx.save();
    ctx.translate(0, size * 0.3);
    ctx.rotate(-swing);
    ctx.fillStyle = "rgba(38, 30, 52, 0.9)";
    ctx.fillRect(-size * 0.008, 0, size * 0.016, size * 0.2);
    ctx.fillStyle = "rgb(232, 206, 190)";
    ctx.fillRect(-size * 0.045, size * 0.18, size * 0.09, size * 0.34);
    ctx.fillStyle = "rgba(150, 60, 50, 0.7)";
    ctx.fillRect(-size * 0.01, size * 0.22, size * 0.02, size * 0.24);
    ctx.restore();
}

// ===== THE REST OF WHAT MOVES =====
function drawStars({ stars }, time) {
    ctx.fillStyle = "rgb(222, 236, 255)";
    stars.forEach(({ x, y, size, speed, phase }) => {
        ctx.globalAlpha = 0.28 + 0.3 * Math.sin(time * speed + phase) + 0.1;
        ctx.beginPath();
        ctx.arc(x, y, size * 0.56, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

// A strip of fog, repeated sideways. Drawn as one pattern, so there is no seam between the repeats.
function drawFog(bank, time) {
    const { image, y, height, width, speed, alpha } = bank;
    const EDGE = 240;                                   // units it reaches past both ends of the scene
    const top = y - height / 2;
    bank.pattern ??= ctx.createPattern(image, "repeat-x");
    bank.pattern.setTransform(new DOMMatrix([width / image.width, 0, 0, height / image.height, (time * speed) % width, top]));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = bank.pattern;
    ctx.fillRect(-EDGE, top, SCENE.width + EDGE * 2, height);
    ctx.globalAlpha = 1;
}

// Each billow sways, swells and turns slowly on its own. Clouds don't turn: their light would too.
function drawMist({ spray, cloud }, { x, y, size, alpha, isCloud }, time) {
    const phase = x * 0.7;
    const swell = 1 + 0.08 * Math.sin(time * 0.13 + phase);
    ctx.save();
    ctx.globalAlpha = alpha * (0.85 + 0.15 * Math.sin(time * 0.2 + phase));
    ctx.translate(x + Math.sin(time * 0.09 + phase) * 34, y + Math.sin(time * 0.12 + phase * 2) * 8);
    ctx.scale(1, 0.62);
    if (!isCloud) ctx.rotate(time * 0.02 * Math.sign(Math.sin(phase)) + phase);
    ctx.drawImage(isCloud ? cloud : spray, -size * swell / 2, -size * swell / 2, size * swell, size * swell);
    ctx.restore();
}

// The moving water is first put together on a small canvas of its own, row by row: that lets it
// spread out and speed up on its way down, and fade at both ends.
const WATER = { width: 96, height: 150 };
const waterCtx = document.createElement("canvas").getContext("2d");
waterCtx.canvas.width = WATER.width;
waterCtx.canvas.height = WATER.height;
const waterEnds = waterCtx.createLinearGradient(0, 0, 0, WATER.height);
waterEnds.addColorStop(0, "rgba(0, 0, 0, 0)");
waterEnds.addColorStop(0.06, "rgba(0, 0, 0, 1)");
waterEnds.addColorStop(0.6, "rgba(0, 0, 0, 0.85)");
waterEnds.addColorStop(1, "rgba(0, 0, 0, 0)");

function drawWaterfall({ water, spray }, { from, to, topWidth, bottomWidth, speed, alpha }, time) {
    const pattern = water.height / 2;                   // the picture holds it twice
    const { width, height } = WATER;
    waterCtx.globalCompositeOperation = "source-over";
    waterCtx.clearRect(0, 0, width, height);
    for (let row = 0; row < height; row++) {
        const share = row / height;
        // Falling water speeds up, which pulls the pattern apart further down.
        const at = (Math.sqrt(share + 0.04) * 0.9 - time * speed) * pattern;
        const wide = width * (topWidth + (bottomWidth - topWidth) * share ** 0.7) / bottomWidth;
        waterCtx.drawImage(water, 0, ((at % pattern) + pattern) % pattern, water.width, 1, (width - wide) / 2, row, wide, 1);
    }
    waterCtx.globalCompositeOperation = "destination-in";
    waterCtx.fillStyle = waterEnds;
    waterCtx.fillRect(0, 0, width, height);

    const fall = to[1] - from[1];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.save();
    ctx.transform(1, 0, (to[0] - from[0]) / fall, 1, from[0], from[1]);
    ctx.drawImage(waterCtx.canvas, -bottomWidth / 2, 0, bottomWidth, fall);
    ctx.restore();
    // Spray drifting up from where it lands.
    const PUFFS = 4;
    for (let i = 0; i < PUFFS; i++) {
        const age = (time * 0.13 + i / PUFFS) % 1;
        const size = bottomWidth * (1 + age * 1.5);
        ctx.globalAlpha = alpha * 0.6 * Math.sin(Math.PI * age);
        ctx.drawImage(spray, to[0] + Math.sin(i * 2.4) * bottomWidth * 0.35 - size / 2, to[1] - fall * (0.1 + age * 0.16) - size / 2, size, size);
    }
    ctx.restore();
}

// Two fans of light turning slowly against each other, so the beams come and go.
function drawRays({ rays }, time) {
    const RADIUS = 1250;
    ctx.globalCompositeOperation = "lighter";
    rays.forEach((image, i) => {
        ctx.save();
        ctx.translate(MOON.x, MOON.y);
        ctx.rotate(Math.sin(time * 0.045 + i * 2) * 0.16);
        ctx.globalAlpha = 0.11 + 0.05 * Math.sin(time * 0.3 + i * 2.4);
        ctx.drawImage(image, -RADIUS, -RADIUS, RADIUS * 2, RADIUS * 2);
        ctx.restore();
    });
    ctx.globalCompositeOperation = "source-over";
}

const SHARPEN_TIME = 0.35;              // seconds a sharp part takes to fade in

function drawLayer(layer, time) {
    const { sway, pivot, phase, depth, sharp } = layer;
    ctx.save();
    if (sway && !reducedMotion.matches) {
        const wind = Math.sin(time * 0.8 + phase) * 0.6 + Math.sin(time * 1.9 + phase * 2) * 0.4;
        ctx.translate(...pivot);
        ctx.transform(1, 0, wind * sway, 1, 0, 0);
        ctx.translate(-pivot[0], -pivot[1]);
    }
    const flicker = 0.82 + 0.1 * Math.sin(time * 1.7 + phase) + 0.06 * Math.sin(time * 5.3 + phase * 3);
    const paint = ({ image, glow, x, y, width, height }, alpha, glowAlpha) => {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = alpha;
        ctx.drawImage(image, x, y, width, height);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = glowAlpha * flicker;
        ctx.drawImage(glow, x, y, width, height);
    };
    const share = sharp ? clamp(sharp.shownFor / SHARPEN_TIME) : 0;
    if (share < 1) paint(layer, 1, 1 - share);
    else if (!coversView(sharp, layer, getSeen(depth))) {
        // The normal picture around the sharp part, where the camera has moved past it.
        ctx.save();
        ctx.beginPath();
        ctx.rect(layer.x, layer.y, layer.width, layer.height);
        ctx.rect(sharp.x, sharp.y, sharp.width, sharp.height);
        ctx.clip("evenodd");
        paint(layer, 1, 1);
        ctx.restore();
    }
    if (sharp) paint(sharp, share, share);
    ctx.restore();
}

// Whether a sharp part holds everything of its layer that can be seen.
function coversView(sharp, layer, seen) {
    return sharp.x <= Math.max(seen.left, layer.x) && sharp.y <= Math.max(seen.top, layer.y)
        && sharp.x + sharp.width >= Math.min(seen.right, layer.x + layer.width)
        && sharp.y + sharp.height >= Math.min(seen.bottom, layer.y + layer.height);
}

// Someone at the fence, watching the lanterns. Drawn around their feet.
function drawFigure(time) {
    const wind = Math.sin(time * 1.1) * 0.6 + Math.sin(time * 2.3 + 1) * 0.4;
    ctx.save();
    ctx.translate(1104, 1012);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
    shadow.addColorStop(0, "rgba(14, 18, 50, 0.6)");
    shadow.addColorStop(1, "rgba(14, 18, 50, 0)");
    ctx.save();
    ctx.scale(1.3, 0.35);
    ctx.fillStyle = shadow;
    ctx.fillRect(-22, -22, 44, 44);
    ctx.restore();

    // Robe
    const robe = ctx.createLinearGradient(-13, 0, 13, 0);
    robe.addColorStop(0, "rgb(214, 234, 246)");
    robe.addColorStop(0.45, "rgb(146, 182, 206)");
    robe.addColorStop(1, "rgb(74, 98, 142)");
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(-5, -56);
    ctx.quadraticCurveTo(-10, -48, -8, -36);
    ctx.quadraticCurveTo(-11, -14, -13 + wind, 0);
    ctx.quadraticCurveTo(0, 5, 13 + wind * 2.4, -1);
    ctx.quadraticCurveTo(8, -18, 7, -36);
    ctx.quadraticCurveTo(9, -50, 5, -56);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(64, 88, 134, 0.6)";
    ctx.lineWidth = 1;
    [[-3, -6], [1, 1], [4, 7]].forEach(([top, bottom]) => {
        ctx.beginPath();
        ctx.moveTo(top, -34);
        ctx.quadraticCurveTo(top, -16, bottom + wind * 1.5, 0);
        ctx.stroke();
    });
    // Sash
    ctx.fillStyle = "rgb(54, 104, 122)";
    ctx.fillRect(-7.6, -39, 14.8, 4);
    ctx.strokeStyle = "rgb(70, 126, 142)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -36);
    ctx.quadraticCurveTo(9 + wind * 3, -24, 10 + wind * 6, -12);
    ctx.stroke();
    // Head, hair and its ribbon
    ctx.fillStyle = "rgb(16, 18, 34)";
    ctx.beginPath();
    ctx.ellipse(0, -62, 5, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(1, -69.5, 2.8, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4.6, -62);
    ctx.quadraticCurveTo(-5, -48, -2 + wind, -38);
    ctx.quadraticCurveTo(3 + wind * 2, -37, 4 + wind * 2, -42);
    ctx.quadraticCurveTo(5, -52, 4.8, -62);
    ctx.fill();
    ctx.strokeStyle = "rgb(206, 226, 240)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2, -68);
    ctx.quadraticCurveTo(9 + wind * 2, -64, 12 + wind * 5, -55 - wind * 2);
    ctx.stroke();
    ctx.restore();
}

// ===== PUTTING IT TOGETHER =====
const FIREWORKS_DEPTH = 0.16;
const fireworks = createFireworks({
    canSee: ({ left, right }) => {
        const seen = getSeen(FIREWORKS_DEPTH);
        return right > seen.left && left < seen.right;
    }
});

// Everything that isn't a lantern, sorted from far to near.
function createStage(scene) {
    return [
        ...scene.layers.map(layer => ({ depth: layer.depth, draw: time => drawLayer(layer, time) })),
        ...scene.fogBanks.map(bank => ({ depth: bank.depth, draw: time => drawFog(bank, time) })),
        ...scene.waterfalls.map(fall => ({ depth: fall.depth, draw: time => drawWaterfall(scene, fall, time) })),
        ...scene.mists.map(mist => ({ depth: mist.depth, draw: time => drawMist(scene, mist, time) })),
        { depth: 0.01, draw: time => drawStars(scene, time) },
        { depth: 0.02, draw: () => fireworks.drawDim(ctx) },
        { depth: 0.03, draw: () => drawMoon(ctx) },
        { depth: FIREWORKS_DEPTH, draw: () => fireworks.draw(ctx, "back") },
        { depth: 0.5, draw: time => drawRays(scene, time) },
        { depth: 0.6, draw: () => fireworks.drawFlashes(ctx) },
        { depth: ON_TERRACE - 0.005, draw: () => fireworks.draw(ctx, "behindBuildings") },
        { depth: ON_TERRACE, draw: drawFigure },
        { depth: 1.1, draw: () => fireworks.draw(ctx, "front") }           // nearer than anything else
    ].sort((a, b) => a.depth - b.depth);
}

function drawScene(scene, stage, time) {
    let next = 0;
    const drawLanternsUpTo = depth => {
        for (; next < lanterns.length && lanterns[next].depth < depth; next++) {
            enterDepth(lanterns[next].depth);
            drawLantern(scene.lantern, lanterns[next], time);
        }
    };
    stage.forEach(({ depth, draw }) => {
        drawLanternsUpTo(depth);
        enterDepth(depth);
        draw(time);
    });
    drawLanternsUpTo(Infinity);
}

// Slow computers get a slightly softer picture instead of a stuttering one.
function createQualityGuard() {
    const FRAMES = 45;
    const TOO_SLOW = 1 / 36;            // seconds per frame
    const PAUSED = 0.3;                 // longer than this is the browser holding the page back
    let frames = 0;
    let sum = 0;
    return frameTime => {
        if (frameTime > PAUSED) return;
        sum += frameTime;
        if (++frames < FRAMES) return;
        if (sum / frames > TOO_SLOW && view.quality > 0.5) {
            view.quality *= 0.8;
            resize();
        }
        frames = 0;
        sum = 0;
    };
}

function run(scene, paintScale) {
    const sharpener = createSharpener(scene.layers, paintScale);
    const stage = createStage(scene);
    const guardQuality = createQualityGuard();
    let time = 0;
    let lastTick = null;
    let isOnScreen = true;
    let request = null;

    const tick = now => {
        const frameTime = lastTick === null ? 0 : (now - lastTick) / 1000;
        const elapsed = Math.min(MAX_FRAME_TIME, frameTime);
        lastTick = now;
        time += elapsed;
        guardQuality(frameTime);
        updateCamera(elapsed, time);
        sharpener.update(elapsed, {
            zoom: camera.goal.zoom, scale: view.scale * camera.goal.zoom, isMoving: camera.isMoving, getSeen
        });
        updateLanterns(elapsed);
        fireworks.update(elapsed);
        drawScene(scene, stage, time);
        request = requestAnimationFrame(tick);
    };
    // Rests while it can't be seen.
    const updateRunning = () => {
        const shouldRun = isOnScreen && !document.hidden;
        if (shouldRun && request === null) {
            lastTick = null;
            request = requestAnimationFrame(tick);
        } else if (!shouldRun && request !== null) {
            cancelAnimationFrame(request);
            request = null;
        }
    };
    new IntersectionObserver(([entry]) => {
        isOnScreen = entry.isIntersecting;
        updateRunning();
    }).observe(frame);
    document.addEventListener("visibilitychange", updateRunning);
    updateRunning();
}

// ===== CONTROLS =====
function releaseLantern(clientX, clientY) {
    const staying = lanterns.filter(({ leaving }) => !leaving);
    if (staying.length >= LANTERN_LIMIT) {
        const oldest = staying.filter(({ isReleased }) => isReleased).reduce((a, b) => (b.age > a.age ? b : a));
        oldest.leaving = Number.EPSILON;                // from here on it counts up by itself
    }
    const depth = random(0.55, 0.98);
    addLantern({ ...toScene(clientX, clientY, depth), depth, age: 0, isReleased: true });
}

function setUpPointer() {
    const pointers = new Map();             // everything touching the scene right now
    let press = null;                       // one finger or the mouse: a tap or a drag
    let pinch = null;                       // two fingers

    const startPress = ({ x, y }, isDrag) => {
        press = { x, y, goal: { ...camera.goal }, isDrag };
    };
    const getPinch = () => {
        const [a, b] = [...pointers.values()];
        return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: fromMiddle((a.x + b.x) / 2, (a.y + b.y) / 2) };
    };
    const startPinch = () => {
        const { distance, middle } = getPinch();
        const { x, y, zoom } = camera.goal;
        // The spot of the scene between the fingers. It stays there while they move.
        pinch = { distance, zoom, spot: { x: x + middle.x / zoom, y: y + middle.y / zoom } };
        press = null;
    };

    canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        canvas.setPointerCapture(event.pointerId);
        if (pointers.size === 1) startPress(pointers.get(event.pointerId), false);
        else if (pointers.size === 2) startPinch();
    });
    canvas.addEventListener("pointermove", event => {
        const pointer = pointers.get(event.pointerId);
        if (pointer) {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
        }
        if (pointer && pinch && pointers.size === 2) {
            const { distance, middle } = getPinch();
            const zoom = clamp(pinch.zoom * distance / pinch.distance, 1, ZOOM_MAX);
            camera.isWandering = false;
            aim({ x: pinch.spot.x - middle.x / zoom, y: pinch.spot.y - middle.y / zoom, zoom });
        } else if (pointer && press) {
            const [movedX, movedY] = [event.clientX - press.x, event.clientY - press.y];
            if (Math.hypot(movedX, movedY) > TAP_TOLERANCE) press.isDrag = true;
            if (press.isDrag) {
                const units = view.width / canvas.clientWidth / view.scale / press.goal.zoom;
                camera.isWandering = false;
                aim({ x: press.goal.x - movedX * units, y: press.goal.y - movedY * units });
            }
        }
        if (event.pointerType === "mouse") {
            const box = canvas.getBoundingClientRect();
            camera.target = {
                x: clamp((event.clientX - box.left) / box.width * 2 - 1, -1, 1),
                y: clamp((event.clientY - box.top) / box.height * 2 - 1, -1, 1)
            };
        }
    });
    const release = event => {
        if (!pointers.delete(event.pointerId)) return;
        if (event.type === "pointerup" && press && !press.isDrag) {
            // With the buttons hidden, a click only brings them back.
            if (isBare()) setBare(false);
            else releaseLantern(event.clientX, event.clientY);
        }
        press = null;
        if (pinch && pointers.size === 1) startPress([...pointers.values()][0], true);     // carry on with one finger
        pinch = null;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);          // the finger scrolls the page instead
    canvas.addEventListener("pointerleave", () => { camera.target = null; });
    // Two fingers zoom the scene, never the page.
    canvas.addEventListener("touchmove", event => {
        if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    }, { passive: false });
    canvas.addEventListener("contextmenu", event => {
        if (touchScreen.matches) event.preventDefault();
    });
}

const zoomLevel = document.getElementById("scenery-zoom-level");
const zoomInButton = document.getElementById("scenery-zoom-in");
const zoomOutButton = document.getElementById("scenery-zoom-out");

function showZoom(zoom) {
    zoomLevel.textContent = `${zoom.toFixed(1).replace(".0", "")}x`;
    zoomInButton.disabled = zoom >= ZOOM_MAX;
    zoomOutButton.disabled = zoom <= 1;
}

function setUpZoom() {
    zoomInButton.addEventListener("click", () => zoomTo(camera.goal.zoom * ZOOM_STEP));
    zoomOutButton.addEventListener("click", () => zoomTo(camera.goal.zoom / ZOOM_STEP));
    zoomLevel.addEventListener("click", () => zoomTo(1));
    // Over the scene (its buttons too) the wheel only ever zooms; it never scrolls the page.
    frame.addEventListener("wheel", event => {
        event.preventDefault();
        const turned = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : 1);
        const isPinch = event.ctrlKey && Math.abs(turned) < 50;
        zoomTo(camera.goal.zoom * Math.exp(-turned * (isPinch ? PINCH_ZOOM : WHEEL_ZOOM)), event.clientX, event.clientY);
    }, { passive: false });
}

function setUpKeyboard() {
    const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const ZOOMS = { "+": ZOOM_STEP, "=": ZOOM_STEP, "-": 1 / ZOOM_STEP, 0: 0 };
    canvas.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const { x, y, zoom } = camera.goal;
        const arrow = ARROWS[event.key];
        if (arrow && (zoom > 1 || (isNarrow() && arrow[0]))) {
            const step = view.width / view.scale / zoom * KEY_STEP;
            camera.isWandering = false;
            aim({ x: x + arrow[0] * step, y: y + arrow[1] * step });
        } else if (event.key in ZOOMS) {
            zoomTo(zoom * ZOOMS[event.key]);
        } else if (isBare() && (event.key === "Enter" || event.key === " ")) {
            setBare(false);
        } else if (event.key === "Enter" || event.key === " ") {
            const box = canvas.getBoundingClientRect();
            releaseLantern(box.left + box.width * random(0.2, 0.8), box.top + box.height * random(0.5, 0.8));
        } else return;
        event.preventDefault();
    });
}

// Back to the whole view, and on a narrow screen towards the sky.
function lookAtSky() {
    camera.isWandering = false;
    aim({ zoom: 1, x: isNarrow() ? PAN_FIREWORKS * getRange(1).x : 0, y: 0 });
}

function getStage(now) {
    if (now < SHOW_START) return "waiting";
    return now < SHOW_END ? "show" : "after";
}

// The clock in the corner, and what happens at midnight and a day later.
function setUpClock() {
    const clock = document.getElementById("scenery-clock");
    const button = document.getElementById("scenery-fireworks");
    let stage = null;

    const update = () => {
        const now = getNow();
        clock.textContent = new Date(now).toTimeString().slice(0, 8);       // 24-hour, in local time
        const newStage = getStage(now);
        if (stage === "waiting" && newStage === "show") lookAtSky();        // it is midnight right now
        stage = newStage;

        // Nothing moves by itself for visitors who asked for less motion; they get the button instead.
        const isCalm = reducedMotion.matches;
        const mode = { waiting: "off", show: "nonstop", after: isNewYear(new Date(now)) ? "occasional" : "off" }[stage];
        fireworks.setMode(isCalm ? "off" : mode);
        button.hidden = stage === "waiting" || (stage === "show" && !isCalm);
        setTimeout(update, 1000 - now % 1000 + 5);                          // at the next full second
    };
    button.addEventListener("click", () => {
        lookAtSky();
        fireworks.startShow();
    });
    update();
}

const MESSAGE_TIME = 2600;               // ms a message stays up
let messageTimer = null;

// A short note at the bottom of the scene.
function showMessage(text) {
    const message = document.getElementById("scenery-message");
    message.textContent = text;
    message.classList.add("is-shown");
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => message.classList.remove("is-shown"), MESSAGE_TIME);
}

function downloadImage(blob) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "scenery.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Copies the picture as it is right now. The clock and the buttons lie on top of the canvas, so they
// aren't in it. Where a browser can't copy images, it is downloaded instead.
async function takeSnapshot() {
    const picture = new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("The picture could not be read."))), "image/png");
    });
    try {
        // Safari only allows this right after the click, so it gets the promise instead of the picture.
        await navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
        showMessage("Image saved to clipboard");
    } catch {
        try {
            downloadImage(await picture);
            showMessage("Image downloaded (this browser couldn't copy it)");
        } catch (error) {
            console.error(error);
            showMessage("The snapshot didn't work, please try again");
        }
    }
}

// Fullscreen without the buttons and the clock.
const isBare = () => frame.classList.contains("is-bare");
function setBare(isOn) {
    frame.classList.toggle("is-bare", isOn);
    if (!isOn) return;
    canvas.focus({ preventScroll: true });          // the button that was pressed is gone now
    showMessage("Click the scene to bring the buttons back");
}

function setUpFullscreen() {
    const button = document.getElementById("scenery-fullscreen");
    const exitButton = document.getElementById("scenery-exit-fullscreen");
    const requestFullscreen = frame.requestFullscreen || frame.webkitRequestFullscreen;

    // iPhones can't put an element in fullscreen, so there the frame just covers the page.
    const setCover = isOn => {
        frame.classList.toggle("scenery-cover", isOn);
        if (!isOn) setBare(false);
        document.body.classList.toggle("scenery-no-scroll", isOn);
    };
    button.addEventListener("click", async () => {
        if (!requestFullscreen) {
            setCover(true);
            return;
        }
        try {
            await requestFullscreen.call(frame);
        } catch {
            setCover(true);
        }
    });
    exitButton.addEventListener("click", () => {
        setCover(false);
        if (document.fullscreenElement || document.webkitFullscreenElement) {
            (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setCover(false);
    });
    document.getElementById("scenery-hide").addEventListener("click", () => setBare(true));
    ["fullscreenchange", "webkitfullscreenchange"].forEach(name => document.addEventListener(name, () => {
        if (!document.fullscreenElement && !document.webkitFullscreenElement) setBare(false);
    }));
}

// Layers are painted for the largest size they can be shown at, within reason for phones.
function getPaintScale() {
    const longSide = Math.min(window.screen.height, window.screen.width * 1.2);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const limit = touchScreen.matches ? 1 : 1.3;
    return clamp(longSide * pixelRatio / VIEW_HEIGHT, 0.7, limit);
}

async function start() {
    const loading = document.getElementById("scenery-loading");
    const bar = document.getElementById("scenery-progress");
    try {
        const paintScale = getPaintScale();
        const scene = await paintScene(paintScale, share => { bar.value = share; });
        resize();
        new ResizeObserver(resize).observe(frame);
        fillLanterns();
        setUpPointer();
        setUpZoom();
        setUpKeyboard();
        setUpClock();
        ["scenery-snapshot", "scenery-snapshot-fullscreen"].forEach(id => document.getElementById(id).addEventListener("click", takeSnapshot));
        run(scene, paintScale);
        frame.classList.add("is-ready");
    } catch (error) {
        console.error(error);
        loading.textContent = "The scene could not be painted in this browser.";
    }
}

setUpFullscreen();
start();
