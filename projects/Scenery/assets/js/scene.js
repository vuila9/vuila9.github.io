// ---------------------------------------------------------------------------
// Scenery - what is where. The scene is 2240 x 1080 units; every layer has a depth from
// 0 (the sky) to 1 (right in front of the visitor) that decides how far it moves with the
// camera. Layers are painted once, when the page loads.
// ---------------------------------------------------------------------------
import {
    lerp, mix, css, noise, createRandom, createPainter, createCanvas, fillShape, strokeLine, coverLights, paintLight, paintHaze,
    paintSky, createFog, createRays, createWaterfall, createSpray, createCloud,
    paintRock, paintGround, paintLeaves, paintBranch, paintNeedles
} from "./paint.js";
import { PALETTE, paintBuilding, paintRampart, paintGateTower, paintGatePorch, paintTorii, paintFence } from "./architecture.js";

export const SCENE = { width: 2240, height: 1080 };
export const MOON = { x: 800, y: 214, radius: 37 };

const WARM = [255, 176, 84];

// ===== SKY =====
function paintMoonlight({ ctx }) {
    const { x, y } = MOON;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    paintLight({ ctx }, x, y, 150, [70, 130, 220], 0.26, ctx);
    paintLight({ ctx }, x + 12, y + 8, 64, [130, 185, 250], 0.34, ctx);
    ctx.restore();
}

// A crescent: a full disc with a bite taken out of its upper left. Drawn on every frame, on
// top of the sky, so the moon stays bright while the fireworks darken everything behind it.
export function drawMoon(ctx) {
    const { x, y, radius } = MOON;
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI * 0.42, Math.PI * 0.72);
    ctx.arc(x - 13, y - 8, radius * 0.99, Math.PI * 0.64, -Math.PI * 0.34, true);
    ctx.closePath();
    ctx.fillStyle = "rgb(238, 248, 255)";
    ctx.fill();
}

function paintSkyLayer(painter) {
    const { ctx, x, y, width, height, baseScale } = painter;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(paintSky(painter, Math.min(0.5, baseScale * 0.5), MOON), x, y, width, height);
    paintMoonlight(painter);
}

// ===== FAR MOUNTAINS =====
function paintHorizon(painter) {
    const { ctx } = painter;
    const ridge = (points, top, bottom, seed) => {
        const wash = ctx.createLinearGradient(0, 440, 0, 640);
        wash.addColorStop(0, css(top));
        wash.addColorStop(1, css(bottom, 0));
        const line = [];
        for (let i = 0; i < points.length - 1; i++) {
            const [x0, y0] = points[i];
            const [x1, y1] = points[i + 1];
            for (let x = x0; x < x1; x += 4) {
                line.push([x, lerp(y0, y1, (x - x0) / (x1 - x0)) + (noise(x * 0.06, seed) - 0.5) * 16
                    + (noise(x * 0.2, seed) - 0.5) * 6]);
            }
        }
        fillShape(ctx, [...line, [points[points.length - 1][0], 660], [points[0][0], 660]], wash);
    };
    ridge([[380, 560], [470, 520], [540, 500], [600, 486], [648, 452], [676, 476], [730, 488], [800, 496], [900, 520],
        [1040, 540]], [58, 84, 150], [84, 118, 186], 3);
    ridge([[360, 580], [450, 556], [510, 512], [548, 488], [590, 520], [640, 540], [740, 566], [900, 600]],
        [46, 66, 126], [70, 98, 164], 8);
}

// ===== THE CLIFFS ON THE LEFT, AND THE TOWER IN THE MIST ON THE RIGHT =====
// A stone bridge with arches under it.
function paintBridge(painter, { from, to, rise, thick, arches, stone, rail }) {
    const { ctx } = painter;
    const deck = share => [lerp(from[0], to[0], share), lerp(from[1], to[1], share) - Math.sin(Math.PI * share) * rise];
    const line = Array.from({ length: 25 }, (_, i) => deck(i / 24));
    ctx.beginPath();
    line.forEach(([x, y]) => ctx.lineTo(x, y));
    // Back along the underside: a pillar, an arch, a pillar...
    const PILLAR = 0.05;
    for (let i = arches; i > 0; i--) {
        const start = i / arches - PILLAR;
        const end = (i - 1) / arches + PILLAR;
        const [x0, y0] = deck(start);
        const [x1, y1] = deck(end);
        const [topX, topY] = deck((start + end) / 2);
        const [footX, footY] = deck(i / arches);
        ctx.lineTo(footX, footY + thick * 6);
        ctx.lineTo(x0, y0 + thick * 6);
        ctx.quadraticCurveTo(x0, topY + thick * 1.2, topX, topY + thick);
        ctx.quadraticCurveTo(x1, topY + thick * 1.2, x1, y1 + thick * 6);
    }
    ctx.lineTo(from[0], from[1] + thick * 6);
    ctx.closePath();
    const wash = ctx.createLinearGradient(0, from[1] - rise, 0, from[1] + thick * 6);
    wash.addColorStop(0, css(stone));
    wash.addColorStop(1, css(mix(stone, [40, 50, 98], 0.7)));
    ctx.fillStyle = wash;
    ctx.fill();
    // The curved underside of each arch catches a little light, with the deck's shadow above it.
    for (let i = 0; i < arches; i++) {
        const [x0, y0] = deck(i / arches + PILLAR);
        const [x1, y1] = deck((i + 1) / arches - PILLAR);
        const [topX, topY] = deck((i + 0.5) / arches);
        ctx.beginPath();
        ctx.moveTo(x0, y0 + thick * 6);
        ctx.quadraticCurveTo(x0, topY + thick * 1.2, topX, topY + thick);
        ctx.quadraticCurveTo(x1, topY + thick * 1.2, x1, y1 + thick * 6);
        ctx.strokeStyle = css(mix(stone, [150, 166, 220], 0.4));
        ctx.lineWidth = 1.6;
        ctx.stroke();
    }
    strokeLine(ctx, line.map(([x, y]) => [x, y + 3]), css(mix(stone, [10, 12, 40], 0.5)), 2.4);
    strokeLine(ctx, line, css(mix(stone, [190, 204, 246], 0.65)), 2);
    strokeLine(ctx, line.map(([x, y]) => [x, y - 8]), css(rail), 2);
    line.filter((_, i) => i % 2 === 0).forEach(([x, y]) => strokeLine(ctx, [[x, y], [x, y - 9]], css(rail), 1.6));
}

function paintMassif(painter) {
    const rock = {
        light: [0.75, -0.65], volume: 60, grain: 0.012, tall: 0.34, rough: 20,
        shadow: [42, 58, 112], middle: [72, 94, 150], lit: [132, 156, 208], moss: [48, 72, 112], mossAmount: 0.42,
        fade: [600, 860]
    };
    paintRock(painter, { ...rock, seed: 4, outline: [
        [-160, 250], [-60, 300], [30, 340], [110, 400], [170, 520], [190, 900], [-160, 900]
    ] });
    paintRock(painter, { ...rock, seed: 9, outline: [
        [205, 420], [240, 350], [285, 324], [330, 330], [362, 312], [392, 338], [424, 402], [452, 470],
        [482, 520], [500, 610], [520, 900], [90, 900], [120, 640], [160, 500]
    ] });
    paintHaze(painter, [78, 108, 178], [[300, 0.16], [520, 0.32], [760, 0.72]]);

    const ghost = {
        colors: { roofDark: [38, 46, 88], roofLight: [84, 104, 166], wall: [52, 48, 88], column: [76, 56, 96], stone: [70, 82, 134] },
        yaw: -0.5, horizon: 366, distance: 760, tile: 5, overhang: 13, lift: 8, lit: 0.12, bright: 0.5
    };
    // The tower stands on a great block of masonry, and the bridge runs straight into it.
    paintBridge(painter, {
        from: [1700, 250], to: [1916, 262], rise: 12, thick: 13, arches: 2, stone: [44, 52, 98], rail: [150, 74, 92]
    });
    const block = { shade: 0.3, flare: 4, buttresses: 0, colors: { ...ghost.colors, stone: [56, 64, 112] } };
    paintRampart(painter, { from: [1910, 274], to: [2070, 274], height: 620, ...block });
    fillShape(painter.ctx, [[1910, 273], [1920, 258], [2070, 258], [2070, 273]], "rgb(74, 86, 138)");
    paintBuilding(painter, { ...ghost, x: 1995, y: 264, width: 96, depth: 70, storeys: 3, storeyHeight: 52, roofHeight: 38, top: "gable" });
    paintRampart(painter, { from: [2040, 312], to: [2330, 316], height: 580, ...block });
    paintBuilding(painter, { ...ghost, x: 2112, y: 304, width: 120, depth: 70, storeys: 2, storeyHeight: 42, roofHeight: 34 });
    [[1912, 282, 36, 40], [1934, 290, 60, 30], [2050, 284, 50, 34]].forEach(([x, y, width, height]) => paintLeaves(painter, {
        x, y, width, height, clumps: 12, leaf: 2, dark: [34, 46, 84], middle: [50, 68, 108], light: [82, 104, 146], ground: 0.4
    }));
    paintHaze({ ...painter, x: 1700, width: 720 }, [58, 72, 134], [[20, 0.3], [260, 0.38], [420, 0.66], [620, 0.9]]);
}

// ===== THE PALACE ON ITS CLIFF =====
// Everything up there is above our eyes and faces left, so its lines climb towards the right.
const UPHILL = { yaw: -0.6, horizon: 366, distance: 760 };
const PALACE = {
    pitch: 0.2, yaw: 0.42, tile: 4.4, bay: 11, overhang: 10, lift: 6, storeyHeight: 20, roofHeight: 20, depth: 40
};

// A square stone tower with a guard house on top.
function paintWatchtower(painter, x, y, { width = 40, base = 90, slope = 0.22, storeys = 1, lit = 0.5 } = {}) {
    paintBuilding(painter, {
        ...PALACE, ...UPHILL, x, y, width, depth: width * 0.9, base, slope, storeys, lit, storeyHeight: 17, roofHeight: 19,
        overhang: 9, top: "gable"
    });
}

const PALACE_ROCK = {
    light: [-0.85, -0.5], volume: 40, grain: 0.016, tall: 0.42, rough: 15,
    shadow: [22, 28, 54], middle: [58, 68, 104], lit: [138, 152, 196], moss: [28, 42, 46], mossAmount: 0.55
};
const PALACE_HAZE = [[70, 86, 150], [[40, 0.2], [250, 0.1], [430, 0.22], [600, 0.5], [820, 0.85]]];
const FAR_LEAVES = { leaf: 1.9, dark: [22, 32, 44], middle: [38, 56, 58], light: [82, 106, 92], ground: 0.5 };

function paintPalaceRock(painter) {
    paintRock(painter, { ...PALACE_ROCK, seed: 21, mossAmount: 0.74, fade: [640, 900], outline: [
        [1010, 470], [1060, 330], [1110, 270], [1300, 230], [1700, 240], [1800, 252], [1850, 300], [1880, 420], [1850, 640],
        [1820, 900], [1000, 900], [990, 600]
    ] });
    return PALACE_ROCK;
}

// A heavy closed door in a stone frame, set into a wall. x, y is the middle of its threshold.
function paintWallDoor({ ctx }, x, y, width, height) {
    const half = width / 2;
    const arch = (out, fill) => {
        ctx.beginPath();
        ctx.moveTo(x - half - out, y);
        ctx.lineTo(x - half - out, y - height * 0.7);
        ctx.quadraticCurveTo(x - half - out, y - height - out, x, y - height - out);
        ctx.quadraticCurveTo(x + half + out, y - height - out, x + half + out, y - height * 0.7);
        ctx.lineTo(x + half + out, y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    };
    arch(3, css([136, 146, 192]));
    arch(0.8, css([26, 22, 48]));
    arch(0, css([92, 36, 46]));
    [-0.66, -0.33, 0, 0.33, 0.66].forEach(share => strokeLine(ctx, [[x + share * half, y - 0.6], [x + share * half, y - height * 0.86]],
        css(share ? [66, 26, 40] : [28, 14, 32]), share ? 0.7 : 1.3));
    [0.24, 0.62].forEach(up => {
        strokeLine(ctx, [[x - half * 0.92, y - height * up], [x + half * 0.92, y - height * up]], css([46, 40, 66]), 1.5);
        [-0.78, -0.45, -0.16, 0.16, 0.45, 0.78].forEach(share => {
            ctx.fillStyle = css(PALETTE.gold, 0.9);
            ctx.fillRect(x + share * half - 0.4, y - height * up - 0.4, 0.8, 0.8);
        });
    });
}

function paintPalace(painter) {
    const rock = paintPalaceRock(painter);
    const house = (x, y, width, options = {}) => paintBuilding(painter, { ...PALACE, ...UPHILL, x, y, width, ...options });
    const glow = (x, y, radius, strength = 0.5) => {
        paintLight(painter, x, y, radius, WARM, strength);
        painter.ctx.save();
        painter.ctx.globalCompositeOperation = "lighter";
        paintLight(painter, x, y, radius * 0.8, [150, 96, 40], strength * 0.8, painter.ctx);
        painter.ctx.restore();
    };
    const bushes = (x, y, width, height, lamp = null) => paintLeaves(painter, {
        ...FAR_LEAVES, x, y, width, height, clumps: 16,
        warm: [236, 184, 88], lamp
    });

    // The keep at the very top.
    house(1572, 238, 190, { base: 42, slope: 0.03, depth: 60, storeys: 2, storeyHeight: 26, roofHeight: 28, overhang: 16, lift: 9, balcony: true, lit: 0.3 });
    house(1452, 266, 236, {
        base: 42, slope: 0.03, depth: 100, storeys: 3, storeyHeight: 34, shrink: 0.84, roofHeight: 48, overhang: 22, lift: 13, balcony: true,
        bay: 14, tile: 4.8, finial: 11, lit: 0.34, colors: { roofLight: [130, 142, 176] }
    });
    house(1648, 262, 230, { base: 26, slope: 0.02, depth: 34, storeyHeight: 26, balcony: true, lit: 0.35, bay: 13 });
    house(1774, 286, 66, { depth: 36, base: 54, slope: 0.1 });
    paintWatchtower(painter, 1688, 262, { width: 62, base: 42, storeys: 2, lit: 0.6 });
    house(1322, 264, 118, { base: 18, slope: 0.03, depth: 52, storeys: 2, storeyHeight: 24, lit: 0.35, balcony: true });

    // The left shoulder.
    paintWatchtower(painter, 1092, 312, { width: 38, base: 92 });
    paintWatchtower(painter, 1178, 292, { width: 34, base: 72 });
    house(1170, 304, 92, { storeys: 2, lit: 0.35 });
    house(1246, 306, 88, { storeys: 2, lit: 0.6 });

    // The town in the middle, where all the light comes from.
    glow(1440, 262, 130, 0.35);
    glow(1350, 250, 80, 0.25);
    bushes(1580, 292, 220, 46, { x: 1500, y: 290, radius: 120 });
    house(1395, 273, 78, { base: 6, lit: 1 });
    house(1478, 267, 70, { base: 6, lit: 1, storeyHeight: 16 });
    house(1545, 279, 60, { base: 6, lit: 1, storeyHeight: 14 });
    house(1430, 297, 64, { base: 6, lit: 1, storeyHeight: 16 });
    house(1500, 305, 72, { base: 6, lit: 1, storeyHeight: 15 });
    glow(1470, 285, 100, 0.34);
    house(1330, 324, 124, { base: 8, slope: 0.02, storeys: 2, depth: 50, storeyHeight: 22, lit: 0.45, balcony: true });
    house(1660, 296, 96, { base: 9, depth: 50, storeys: 1, lit: 0.9, roofHeight: 28 });
    glow(1690, 282, 85, 0.35);
    bushes(1610, 310, 130, 40, { x: 1660, y: 296, radius: 90 });
    bushes(1740, 306, 90, 40, { x: 1700, y: 300, radius: 80 });
    bushes(1530, 312, 70, 30, { x: 1500, y: 300, radius: 90 });

    // The bastions on the left, and the terrace wall under the big hall.
    paintRampart(painter, { from: [1112, 280], to: [1166, 276], height: 104, shade: 0.95, buttresses: 4 });
    paintRampart(painter, { from: [1160, 300], to: [1258, 290], height: 92, shade: 1, buttresses: 6 });
    paintRampart(painter, { from: [1254, 336], to: [1384, 328], height: 74, shade: 0.75, buttresses: 6, flare: 2 });

    // The great wall, with its towers.
    // The towers grow out of it: its top edge runs into theirs, and their guard houses stand above.
    paintRampart(painter, { from: [1764, 322], to: [1850, 328], height: 104, shade: 0.55, band: 17 });
    paintRampart(painter, { from: [1512, 334], to: [1722, 334], height: 104, shade: 0.78, band: 17 });
    paintRampart(painter, { from: [1366, 350], to: [1482, 345], height: 88, shade: 0.9, buttresses: 6 });
    house(1412, 350, 74, { depth: 26, lit: 0.85, storeyHeight: 18 });
    [[1532, 336], [1784, 325]].forEach(([x, y]) => {       // the shade each tower throws on the wall beside it
        const shade = painter.ctx.createLinearGradient(x - 14, 0, x + 40, 0);
        shade.addColorStop(0, "rgba(22, 26, 58, 0.72)");
        shade.addColorStop(1, "rgba(22, 26, 58, 0)");
        fillShape(painter.ctx, [[x - 24, y], [x + 14, y], [x + 44, y + 100], [x - 24, y + 100]], shade);
    });
    [1580, 1630, 1680].forEach(x => paintStoneLamp(painter, x, 333, 9));
    paintStoneLamp(painter, 1806, 324, 9);
    paintGateTower(painter, { x: 1497, y: 420, scale: 1.32, height: 69, lit: 0.6 });
    paintGateTower(painter, { x: 1741, y: 410, scale: 1.32, height: 69, lit: 0.6 });
    glow(1466, 330, 46, 0.4);
    glow(1590, 318, 40, 0.4);

    // The lowest halls stand right behind the gate, around a court on two levels.
    bushes(1180, 396, 80, 60);
    // The right one stands on a stone wall of its own, since the court ends beside it.
    paintRampart(painter, { from: [1314, 389], to: [1400, 385], height: 66, shade: 0.88, buttresses: 5, flare: 3 });
    house(1350, 388, 84, { storeys: 2, lit: 0.6, depth: 34 });
    house(1224, 404, 84, { base: 7, slope: 0.02, storeys: 2, lit: 0.5, depth: 36, storeyHeight: 22 });

    // The upper level: a Japanese gate at the top of the stairs, and a door in the wall behind it.
    const COURT = { top: [104, 112, 152], bottom: [122, 128, 168], paving: 1, slabs: { size: 15, tilt: 0.09 } };
    paintWallDoor(painter, 1291, 397, 17, 21);
    paintGround(painter, [[1236, 404], [1262, 396], [1322, 397], [1346, 397], [1348, 422], [1222, 411]], COURT);
    [1276, 1308].forEach(x => paintStoneLamp(painter, x, 402, 9));
    paintTorii(painter, { x: 1290, y: 413, width: 33, height: 33, tilt: 0.09 });

    // The lower level, and the wall and stairs between them.
    paintRampart(painter, { from: [1218, 411], to: [1348, 423], height: 27, shade: 0.8, flare: 1 });
    paintGround(painter, [[1214, 437], [1350, 449], [1356, 516], [1200, 508]], COURT);
    paintStairs(painter, { top: [1289, 416], bottom: [1267, 474], topWidth: 27, bottomWidth: 42, steps: 11, tilt: 0.09 });
    glow(1290, 420, 56, 0.2);
    const lamp = { x: 1284, y: 426, radius: 44 };
    [[1240, 438, 36, 20], [1228, 446, 30, 20], [1320, 446, 34, 20], [1338, 440, 34, 26], [1364, 446, 60, 28],
        [1340, 406, 26, 18]].forEach(place => bushes(...place, lamp));
    [[1248, 455, 13], [1304, 460, 13]].forEach(place => paintStoneLamp(painter, ...place));
    // Undergrowth along the foot of the wall and its towers.
    [[1400, 432, 80, 28], [1440, 420, 50, 26], [1466, 438, 70, 28], [1520, 432, 60, 26], [1630, 436, 90, 26], [1712, 428, 80, 28],
        [1690, 434, 50, 24],
        [1456, 434, 46, 28], [1484, 440, 50, 26], [1702, 424, 48, 28], [1746, 420, 60, 26]].forEach(place => bushes(...place));

    // Tall crags in front of the walls.
    paintRock(painter, { ...rock, seed: 31, volume: 26, mossAmount: 0.36, contrast: 1.15, outline: [
        [1006, 440], [1030, 360], [1058, 292], [1082, 282], [1104, 306], [1140, 330], [1158, 400], [1190, 470],
        [1200, 640], [1000, 640], [994, 520]
    ] });
    bushes(1100, 298, 60, 24);
    bushes(1146, 352, 46, 50);
    bushes(1552, 434, 130, 34);
    bushes(1780, 430, 110, 36);

    paintHaze(painter, PALACE_HAZE[0], PALACE_HAZE[1]);
}

// Crags in front of the walls. The waterfalls come out from behind them.
function paintCrags(painter) {
    const rock = PALACE_ROCK;
    paintRock(painter, { ...rock, seed: 37, volume: 24, mossAmount: 0.66, fade: [520, 720], outline: [
        [1346, 560], [1372, 500], [1400, 458], [1424, 440], [1458, 446], [1504, 476], [1542, 545], [1560, 740], [1330, 740]
    ] });
    paintRock(painter, { ...rock, seed: 41, volume: 24, mossAmount: 0.5, shadow: [30, 36, 68], fade: [540, 780], outline: [
        [1584, 620], [1612, 490], [1638, 400], [1664, 344], [1686, 372], [1704, 432], [1712, 500], [1692, 560], [1654, 620],
        [1630, 700], [1616, 800], [1590, 800]
    ] });
    const bushes = (x, y, width, height) => paintLeaves(painter, { ...FAR_LEAVES, x, y, width, height, clumps: 14 });
    bushes(1660, 380, 34, 26);
    bushes(1622, 470, 30, 40);
    bushes(1706, 460, 36, 44);
    [[1436, 440, 60, 22], [1404, 470, 40, 34], [1500, 480, 50, 34], [1470, 520, 80, 44], [1384, 530, 40, 60],
        [1534, 560, 44, 50]].forEach(place => bushes(...place));
    paintHaze(painter, PALACE_HAZE[0], PALACE_HAZE[1]);
}

// ===== THE PLATEAU IN THE MIDDLE =====
// A flight of stone steps coming straight towards the visitor, between two low walls. Each step
// is a bright tread with a dark front, and they get bigger as they come closer. "tilt" turns them a
// little: how far each step drops per unit to the right.
function paintStairs({ ctx }, { top, bottom, topWidth, bottomWidth, steps, tilt = 0 }) {
    // Middle of the step and half its width, from the top (0) to the foot (1).
    const at = share => {
        const near = share ** 1.25;
        return [lerp(top[0], bottom[0], near), lerp(top[1], bottom[1], near), lerp(topWidth, bottomWidth, near) / 2];
    };
    const point = ([x, y], out, up = 0) => [x + out, y + out * tilt - up];
    const slab = (from, to, color) => fillShape(ctx,
        [point(from, -from[2]), point(from, from[2]), point(to, to[2]), point(to, -to[2])], color);
    for (let i = 0; i < steps; i++) {
        const back = at(i / steps);
        const edge = at((i + 0.55) / steps);
        const foot = at((i + 1) / steps);
        const light = i / steps;
        slab(back, edge, css(mix([118, 130, 178], [164, 178, 224], light)));
        slab(edge, foot, css(mix([44, 52, 90], [56, 64, 106], light)));
    }
    const [first, last] = [at(0), at(1)];
    const thick = topWidth / 11;
    [-1, 1].forEach(side => {
        const inner = [first[2] * side, last[2] * side];
        const outer = [(first[2] + thick) * side, (last[2] + thick * 1.7) * side];
        const [low, high] = [thick * 1.2, thick * 2.2];
        // Both faces of the wall and its front end, then the top.
        [inner, outer].forEach(edge => fillShape(ctx,
            [point(first, edge[0], low), point(last, edge[1], high), point(last, edge[1]), point(first, edge[0])], css([62, 70, 114])));
        fillShape(ctx, [point(last, inner[1], high), point(last, outer[1], high), point(last, outer[1]), point(last, inner[1])],
            css([104, 116, 164]));
        fillShape(ctx, [point(first, inner[0], low), point(last, inner[1], high), point(last, outer[1], high), point(first, outer[0], low)],
            css([150, 164, 212]));
    });
}

// A pillar with a gilded bird on top; a pair of them watches the foot of the stairs.
function paintGuardian(painter, x, y, height) {
    const { ctx } = painter;
    const stone = [112, 124, 172];
    fillShape(ctx, [[x - 6, y + 1], [x + 6, y + 1], [x + 5, y - 5], [x - 5, y - 5]], css(stone));
    fillShape(ctx, [[x - 3.2, y - 5], [x + 0.6, y - 5], [x + 0.6, y - height], [x - 3.2, y - height]], css([150, 164, 212]));
    fillShape(ctx, [[x + 0.6, y - 5], [x + 3.2, y - 5], [x + 3.2, y - height], [x + 0.6, y - height]], css([68, 78, 124]));
    fillShape(ctx, [[x - 5, y - height], [x + 5, y - height], [x + 4, y - height - 3], [x - 4, y - height - 3]], css(stone));
    ctx.fillStyle = css(PALETTE.gold);
    ctx.beginPath();
    ctx.moveTo(x - 1, y - height - 3);
    ctx.quadraticCurveTo(x - 6, y - height - 8, x - 7, y - height - 15);
    ctx.quadraticCurveTo(x - 2, y - height - 12, x, y - height - 9);
    ctx.quadraticCurveTo(x + 1, y - height - 14, x + 4, y - height - 14);
    ctx.quadraticCurveTo(x + 3, y - height - 7, x + 1.5, y - height - 3);
    ctx.fill();
    paintLight(painter, x, y - height - 8, 16, WARM, 0.35);
}

function paintStoneLamp(painter, x, y, height) {
    const { ctx } = painter;
    strokeLine(ctx, [[x, y], [x, y - height]], css([92, 104, 150]), height * 0.16);
    strokeLine(ctx, [[x - height * 0.13, y], [x + height * 0.13, y]], css([116, 128, 176]), height * 0.12);
    ctx.fillStyle = css([255, 206, 122]);
    ctx.fillRect(x - height * 0.1, y - height * 1.18, height * 0.2, height * 0.2);
    strokeLine(ctx, [[x - height * 0.2, y - height * 1.2], [x, y - height * 1.34], [x + height * 0.2, y - height * 1.2]],
        css([52, 60, 98]), height * 0.09);
    paintLight(painter, x, y - height, height * 0.8, WARM, 0.45);
}

function paintPlateau(painter) {
    const { ctx } = painter;
    const rock = {
        light: [-0.85, -0.5], volume: 30, grain: 0.019, tall: 0.46, rough: 14,
        shadow: [18, 24, 46], middle: [48, 60, 92], lit: [128, 146, 188], moss: [26, 42, 42], mossAmount: 0.62
    };
    const bushes = (x, y, width, height, options = {}) => paintLeaves(painter, {
        x, y, width, height, clumps: Math.round(8 + width * height / 500), leaf: 2.1,
        dark: [18, 28, 38], middle: [34, 54, 54], light: [84, 112, 94], ground: 0.55, ...options
    });

    // The lone rock with its watchtower.
    paintRock(painter, { ...rock, seed: 51, contrast: 1.15, outline: [
        [826, 412], [846, 398], [900, 394], [968, 396], [994, 416], [1008, 470], [1020, 530], [1040, 610], [796, 610],
        [806, 520], [818, 460]
    ] });
    paintBuilding(painter, {
        ...PALACE, ...UPHILL, x: 930, y: 412, width: 62, depth: 26, lit: 1, storeyHeight: 17, roofHeight: 17, overhang: 9, base: 14
    });
    paintWatchtower(painter, 868, 418, { width: 38, base: 42, slope: 0.16, lit: 0.7 });
    [[838, 420, 34, 20], [900, 424, 50, 18], [968, 416, 54, 26], [992, 448, 38, 44], [1000, 500, 44, 50], [950, 444, 60, 26],
        [850, 540, 60, 44], [910, 552, 90, 40], [980, 556, 70, 44]].forEach(place => bushes(...place));

    // The land: a cliff with a flat, grassy top.
    paintRock(painter, { ...rock, seed: 57, rough: 20, volume: 44, fade: [800, 930], fadeRise: [1130, 0.52], outline: [
        [728, 556], [790, 534], [900, 548], [1040, 556], [1180, 540], [1330, 540], [1420, 552], [1466, 584], [1474, 650],
        [1446, 740], [1420, 820], [1400, 970], [800, 970], [790, 800], [770, 700], [740, 620]
    ] });
    // On the right it runs on into the mountain behind: a wooded flank down to the waterfall.
    paintRock(painter, { ...rock, seed: 58, rough: 12, volume: 26, contrast: 0.85, mossAmount: 0.75, fade: [620, 760], fadeRight: [1500, 1580],
        outline: [
            [1380, 520], [1430, 476], [1476, 462], [1512, 480], [1536, 530], [1552, 600], [1574, 680], [1604, 770], [1630, 970], [1380, 970]
        ] });
    paintGround(painter, [[792, 588], [880, 566], [1010, 562], [1130, 566], [1290, 566], [1322, 606], [1290, 628], [1200, 632],
        [1100, 632], [1040, 660], [940, 664], [850, 640], [784, 612]]);

    // The gate fills a gap in the mountain. On its left, a wooded hillside climbs from the grass to
    // the gate and up against the big cliff; the trees hide where the two meet...
    paintRock(painter, { ...rock, seed: 59, rough: 8, volume: 16, contrast: 0.7, mossAmount: 1, outline: [
        [930, 580], [980, 556], [1030, 532], [1076, 500], [1116, 466], [1150, 440], [1180, 436], [1204, 480], [1330, 490], [1420, 500],
        [1440, 606], [1000, 606]
    ] });
    [[1168, 408, 60, 44], [1136, 428, 80, 50], [1100, 456, 80, 50], [1160, 446, 70, 44], [1064, 484, 80, 48], [1128, 474, 80, 44],
        [1026, 512, 76, 44], [1094, 504, 80, 40], [986, 536, 70, 38], [1056, 530, 80, 36], [1154, 500, 60, 40], [1014, 554, 70, 26],
        [936, 572, 60, 24], [968, 566, 50, 24]]
        .forEach(place => bushes(...place));
    paintRock(painter, { ...rock, seed: 60, rough: 8, volume: 14, contrast: 1.1, mossAmount: 0.4, outline: [
        [1086, 572], [1092, 536], [1108, 512], [1126, 518], [1140, 544], [1146, 576]
    ] });
    [[1080, 568, 60, 26], [1140, 566, 50, 28]].forEach(place => bushes(...place));

    // The entry, turned towards the stairs: a red gate hall with closed doors, which ties
    // the two towers together.
    const TURN = 0.13;
    // A paved platform for all of it, held up by a low wall along its front edge.
    paintRampart(painter, { from: [1141, 505], to: [1322, 529], height: 17, shade: 0.7, flare: 1 });
    paintGround(painter, [[1141, 503], [1147, 486], [1212, 466], [1334, 488], [1322, 527]],
        { top: [96, 106, 150], bottom: [116, 126, 172], paving: 1, slabs: { size: 17, tilt: TURN } });
    paintGateTower(painter, { x: 1200, y: 488, scale: 1.06, lit: 0.6 });
    paintBuilding(painter, {
        ...PALACE, x: 1267, y: 497, width: 88, depth: 14, storeyHeight: 44, roofHeight: 17, overhang: 7, lift: 2, lit: 0, yaw: -0.38,
        pitch: 0.32, bay: 11
    });
    paintGatePorch(painter, { x: 1262, y: 501, width: 36, height: 34, tilt: TURN, frame: [1226, 1309] });
    paintGateTower(painter, { x: 1318, y: 503, scale: 1.06, lit: 0.6 });

    // ...and the crag on its right, which the tower disappears behind.
    paintRock(painter, { ...rock, seed: 61, rough: 12, volume: 24, contrast: 1.2, mossAmount: 0.5, outline: [
        [1326, 606], [1334, 530], [1346, 470], [1362, 424], [1386, 396], [1404, 404], [1418, 432], [1434, 470], [1444, 530], [1440, 588], [1400, 606]
    ] });
    [[1352, 500, 34, 44], [1424, 452, 50, 30], [1432, 500, 50, 50], [1410, 530, 70, 44], [1446, 556, 40, 50]].forEach(place => bushes(...place));

    // Stairs that come down at the same angle, and a paved way across the grass.
    paintGround(painter, [[1140, 584], [1216, 592], [1200, 608], [1120, 618], [960, 624], [850, 610], [874, 600], [1010, 602], [1100, 594]],
        { top: [120, 130, 172], bottom: [92, 102, 142], paving: 1 });
    paintStairs(painter, { top: [1234, 516], bottom: [1176, 592], topWidth: 46, bottomWidth: 64, steps: 11, tilt: TURN });
    [[1136, 510, 34, 26], [1168, 532, 52, 26], [1130, 556, 60, 44], [1272, 552, 70, 52], [1240, 580, 50, 36], [1306, 540, 50, 40], [1326, 528, 40, 30]]
        .forEach(place => bushes(...place));
    paintGuardian(painter, 1130, 594, 34);
    paintGuardian(painter, 1222, 608, 34);
    [[1086, 600], [1036, 594], [986, 588]].forEach(([x, y]) => paintStoneLamp(painter, x, y, 15));

    // Trees over the seam between the platform and the mountain.
    [[1476, 470, 80, 40], [1512, 502, 60, 50], [1460, 510, 70, 44], [1524, 556, 44, 40], [1486, 550, 80, 44],
        [1496, 604, 70, 44], [1462, 644, 60, 32]]
        .forEach(place => bushes(...place));

    // The small inn below the wall, on a grassy shelf of the hillside. A worn path leads to its door
    // from the foot of the gate's stairs. INN_TILT: how far level lines drop per unit to the right.
    const INN_TILT = 0.125;
    [[1332, 562, 70, 34], [1392, 560, 80, 36], [1446, 574, 60, 40], [1296, 578, 40, 26]].forEach(place => bushes(...place));
    paintRock(painter, { ...rock, seed: 77, rough: 9, volume: 18, mossAmount: 0.8, fade: [660, 720], outline: [
        [1270, 612], [1296, 590], [1380, 586], [1452, 592], [1474, 612], [1482, 660], [1470, 720], [1280, 720], [1262, 660]
    ] });
    paintGround(painter, [[1268, 606], [1290, 584], [1330, 572], [1440, 580], [1472, 604], [1462, 626], [1400, 628], [1330, 620], [1284, 618]],
        { top: [70, 88, 98], bottom: [50, 70, 66], paving: 0 });
    paintGround(painter, [[1186, 596], [1230, 598], [1290, 595], [1326, 599], [1350, 601], [1358, 604], [1357, 607],
        [1348, 610], [1330, 611], [1306, 609], [1284, 608], [1236, 613],
        [1180, 614]], { top: [120, 130, 172], bottom: [92, 102, 142], paving: 1 });
    const inn = {
        ...PALACE, pitch: 0.3, yaw: -0.4, storeyHeight: 21, roofHeight: 23, base: 5, slope: 0.03, depth: 38, overhang: 9
    };
    paintLight(painter, 1350, 606, 62, WARM, 0.32);
    paintBuilding(painter, { ...inn, x: 1420, y: 600, width: 50, depth: 30, lit: 0.7, roofHeight: 19, storeyHeight: 19 });
    paintBuilding(painter, { ...inn, x: 1358, y: 592, width: 78, lit: 0.85 });
    // Its door, two steps up from the terrace, with a paper lantern on both sides.
    const door = (dx, up) => [1349 + dx, 592.5 + dx * INN_TILT - up];
    coverLights(painter, [door(-14, 1), door(14, 1), door(14, 18), door(-14, 18)]);
    fillShape(ctx, [door(-7, 0), door(7, 0), door(7, 17), door(-7, 17)], css([44, 20, 30]));
    [-1, 1].forEach(side => fillShape(ctx, [door(side * 7, 0), door(side * 14, 0), door(side * 14, 16.5), door(side * 7, 16.5)], css([84, 32, 40])));
    [-1, 1].forEach(side => {
        fillShape(ctx, [door(side * 0.5, 0.6), door(side * 6.2, 0.6), door(side * 6.2, 16), door(side * 0.5, 16)], css([122, 48, 48]));
        fillShape(ctx, [door(side * 1.4, 8), door(side * 5.3, 8), door(side * 5.3, 14.8), door(side * 1.4, 14.8)], css([255, 214, 134]));
        [10.2, 12.5].forEach(up => strokeLine(ctx, [door(side * 1.4, up), door(side * 5.3, up)], css([140, 68, 44]), 0.5));
        const [x, y] = door(side * 10.5, 11);
        strokeLine(ctx, [[x, y - 5], [x, y - 3]], css([40, 24, 34]), 0.8);
        ctx.fillStyle = css([236, 104, 58]);
        ctx.beginPath();
        ctx.ellipse(x, y, 2.3, 3.1, 0, 0, Math.PI * 2);
        ctx.fill();
        strokeLine(ctx, [[x - 1.3, y - 3], [x + 1.3, y - 3]], css([40, 24, 34]), 0.8);
        strokeLine(ctx, [[x - 1.3, y + 3], [x + 1.3, y + 3]], css([40, 24, 34]), 0.8);
        paintLight(painter, x, y, 13, [255, 140, 70], 0.5);
    });
    paintStairs(painter, { top: door(0, 0), bottom: door(-3, -8.5), topWidth: 17, bottomWidth: 22, steps: 3, tilt: INN_TILT });
    [[1300, 606, 14], [1392, 617, 12], [1454, 620, 12]].forEach(place => paintStoneLamp(painter, ...place));
    [[1290, 632, 60, 28], [1346, 634, 60, 22], [1402, 640, 80, 28], [1462, 636, 56, 40], [1472, 606, 40, 30], [1318, 656, 50, 26],
        [1304, 616, 24, 10], [1432, 618, 26, 11]].forEach(place => bushes(...place));

    // Rocks and trees along the front edge.
    paintRock(painter, { ...rock, seed: 63, volume: 24, contrast: 0.95, outline: [
        [742, 600], [754, 548], [776, 514], [800, 504], [822, 528], [836, 566], [850, 596], [800, 612]
    ] });
    // The left side is one slope, from the boulder down to the lower ledge.
    paintRock(painter, { ...rock, seed: 73, rough: 13, volume: 24, contrast: 0.85, mossAmount: 0.8, outline: [
        [728, 574], [752, 556], [780, 588], [820, 622], [850, 670], [880, 740], [880, 820], [716, 820], [712, 760], [722, 700],
        [716, 650], [724, 610]
    ] });
    [[748, 566, 44, 34], [772, 594, 60, 30], [818, 606, 70, 28], [856, 594, 50, 24], [736, 606, 44, 36], [770, 634, 70, 40],
        [816, 652, 70, 40], [740, 664, 48, 44], [784, 682, 70, 40], [838, 692, 70, 40], [744, 716, 56, 36]]
        .forEach(place => bushes(...place));
    paintRock(painter, { ...rock, seed: 67, volume: 26, mossAmount: 0.42, contrast: 1.2, fade: [790, 920], fadeRise: [1130, 0.52], outline: [
        [1022, 700], [1036, 630], [1062, 594], [1092, 600], [1128, 624], [1172, 690], [1196, 790], [1200, 960], [980, 960], [986, 780]
    ] });
    [[840, 650, 100, 40], [930, 668, 120, 44], [986, 700, 60, 60], [1146, 638, 90, 40], [1230, 626, 110, 34], [1330, 626, 120, 36],
        [1430, 620, 70, 40], [1196, 690, 70, 60], [1290, 676, 100, 50], [1400, 676, 80, 46], [1246, 726, 90, 44], [1336, 700, 70, 34],
        [1080, 760, 80, 40], [890, 700, 80, 34]].forEach(place => bushes(...place));

    // The lower ledge in front of it, with a pavilion.
    paintRock(painter, { ...rock, seed: 71, rough: 12, volume: 30, contrast: 0.95, fade: [850, 965], outline: [
        [714, 800], [720, 748], [752, 730], [800, 738], [880, 736], [960, 740], [1004, 768], [1012, 840], [1000, 970], [736, 970], [718, 870]
    ] });
    [[728, 752, 50, 40], [776, 738, 70, 30], [838, 734, 70, 26], [936, 738, 80, 28], [722, 812, 40, 50]].forEach(place => bushes(...place));
    paintGround(painter, [[776, 762], [830, 746], [930, 746], [988, 768], [970, 790], [880, 802], [800, 792]], { paving: 0.7 });
    paintBuilding(painter, {
        ...PALACE, x: 884, y: 778, width: 62, depth: 34, lit: 0.6, storeyHeight: 19, roofHeight: 22, yaw: 0.3, pitch: 0.34,
        base: 8, slope: 0.03, colors: { roofLight: [138, 160, 208] }
    });
    [[800, 768, 50, 30], [962, 762, 60, 34], [840, 808, 90, 30], [940, 806, 90, 34], [780, 820, 60, 40], [986, 810, 50, 50]]
        .forEach(place => bushes(...place));

    paintHaze(painter, [62, 78, 140], [[380, 0.1], [560, 0.1], [720, 0.26], [900, 0.7], [960, 0.85]]);
}

// ===== THE PAGODA ISLAND =====
// A straight stone causeway with a low wall on both sides, from a landing out into the clouds.
// from and to: [x, y, half its width]. We look at it from the right and above, so its left flank shows.
function paintCauseway({ ctx }, from, to) {
    const TILT = -0.2;                      // the joints across it climb to the right
    const at = (share, side, up = 0) => {
        const near = share ** 1.3;          // things get bigger as they come closer
        const half = lerp(from[2], to[2], near) * side;
        return [lerp(from[0], to[0], near) + half, lerp(from[1], to[1], near) + half * TILT - up * lerp(1, 2, near)];
    };
    const strip = (side0, up0, side1, up1, color) => fillShape(ctx,
        [at(0, side0, up0), at(1, side0, up0), at(1, side1, up1), at(0, side1, up1)], color);
    const WALL = 5;
    const DEEP = 46;

    // The flank, with piers that reach down into the cloud.
    strip(-1.16, 0, -1.16, -DEEP, css([44, 52, 92]));
    for (let pier = 0; pier < 7; pier++) {
        const share = pier / 7;
        fillShape(ctx, [at(share, -1.16, 0), at(share + 0.05, -1.16, 0), at(share + 0.05, -1.16, -DEEP), at(share, -1.16, -DEEP)], css([70, 80, 126]));
    }
    // The road: worn slabs with a few shallow steps.
    strip(-1, 0, 1, 0, css([106, 118, 164]));
    const SLABS = 26;
    for (let slab = 0; slab < SLABS; slab++) {
        const [share, next] = [slab / SLABS, (slab + 1) / SLABS];
        const tone = noise(slab * 1.7, 5) * 0.5;
        fillShape(ctx, [at(share, -1), at(share, 1), at(next, 1), at(next, -1)], css(mix([92, 104, 150], [132, 144, 190], tone * 2)));
        strokeLine(ctx, [at(share, -1), at(share, 1)], "rgba(44, 52, 94, 0.6)", slab % 5 ? 0.8 : 2.2);
        strokeLine(ctx, [at(share + 0.5 / SLABS, slab % 2 ? -0.3 : 0.3), at(next, slab % 2 ? -0.3 : 0.3)], "rgba(44, 52, 94, 0.35)", 0.7);
    }
    // The walls: we see the inside of the right one and the outside of the left one.
    strip(1, 0, 1, WALL, css([62, 72, 116]));
    strip(1, WALL, 1.16, WALL, css([146, 160, 206]));
    strip(-1.16, 0, -1.16, WALL, css([84, 96, 144]));
    strip(-1.16, WALL, -1, WALL, css([160, 174, 220]));
    for (let post = 0; post <= 9; post++) {
        [1.08, -1.08].forEach(side => {
            const [foot, head] = [at(post / 9, side, 0), at(post / 9, side, WALL + 3.4)];
            strokeLine(ctx, [foot, head], css([98, 110, 158]), 3.4);
            strokeLine(ctx, [[head[0] - 1.6, head[1]], [head[0] + 1.6, head[1]]], css([172, 186, 230]), 2.2);
        });
    }
}

// Old steps cut into the rock: broad, uneven slabs without walls beside them. from and to are the
// middle of the top and the bottom step, with half their width.
function paintRockSteps({ ctx, random }, from, to, steps) {
    const at = share => from.map((value, axis) => lerp(value, to[axis], share));
    // The hollow they are cut into.
    const hollow = ([x, y, half], out) => [[x - half - out, y], [x + half + out, y]];
    const [[a, b], [c, d]] = [hollow(from, 3), hollow(to, 6)];
    ctx.save();
    ctx.shadowColor = "rgb(20, 26, 52)";
    ctx.shadowBlur = 10;
    fillShape(ctx, [a, b, d, c], "rgba(24, 30, 58, 0.75)");
    ctx.restore();
    for (let step = 0; step < steps; step++) {
        const [x, y, half] = at(step / steps);
        const deep = (to[1] - from[1]) / steps;
        const [left, right] = [x - half * random.range(0.88, 1.12), x + half * random.range(0.88, 1.12)];
        const slant = random.range(-0.5, 0.9);
        const tone = random.range(0, 0.3);
        const tread = [[left + 1, y], [right - 1, y + slant], [right, y + slant + deep * 0.62], [left, y + deep * 0.62]];
        fillShape(ctx, tread, css(mix([98, 110, 154], [136, 148, 192], tone + step / steps * 0.4)));
        fillShape(ctx, [tread[3], tread[2], [right, y + slant + deep * 1.08], [left, y + deep * 1.08]], css(mix([56, 66, 108], [74, 84, 128], tone * 2)));
        strokeLine(ctx, [tread[3], tread[2]], "rgba(178, 192, 234, 0.6)", 0.6);
        const crack = lerp(left, right, random.range(0.25, 0.75));
        strokeLine(ctx, [[crack, y + 0.4], [crack + 1, y + deep * 1.05]], "rgba(40, 48, 88, 0.5)", 0.6);
    }
}

// The way down from the pagoda: two short flights cut into the rock with a turn between them, half
// hidden by trees, to a landing at the foot of the crag. There the causeway leaves the mountain.
function paintPagodaPath(painter) {
    const PAVED = { top: [104, 116, 160], bottom: [92, 104, 148], paving: 1 };
    const bushes = (x, y, width, height) => paintLeaves(painter, {
        x, y, width, height, clumps: Math.round(8 + width * height / 160), leaf: 2.3,
        dark: [15, 24, 36], middle: [30, 46, 54], light: [76, 100, 96], ground: 0.5, moon: [0.4, -0.85]
    });
    paintRockSteps(painter, [578, 770, 13], [548, 802, 16], 7);
    paintRampart(painter, { from: [520, 813], to: [570, 814], height: 14, shade: 0.45, flare: 1 });
    paintGround(painter, [[524, 803], [534, 799], [566, 800], [572, 813], [518, 813]], PAVED);
    paintRockSteps(painter, [536, 814, 15], [560, 854, 19], 8);
    paintCauseway(painter, [562, 874, 13], [676, 1180, 28]);
    paintRampart(painter, { from: [522, 876], to: [548, 881], height: 18, shade: 0.45, flare: 2 });
    paintGround(painter, [[526, 856], [540, 850], [586, 850], [598, 866], [580, 880], [546, 882], [520, 874]], PAVED);
    [[602, 780, 36, 26], [552, 784, 20, 14], [518, 800, 30, 20], [582, 806, 34, 24], [510, 828, 34, 34], [572, 826, 30, 24],
        [588, 842, 40, 26], [522, 848, 26, 20], [608, 866, 34, 26], [512, 880, 30, 24]].forEach(place => bushes(...place));
    [[532, 874, 14], [590, 866, 14]].forEach(place => paintStoneLamp(painter, ...place));
}

function paintIsland(painter) {
    const rock = {
        light: [0.5, -0.75], volume: 40, grain: 0.017, tall: 0.42, rough: 18,
        shadow: [18, 24, 48], middle: [40, 50, 84], lit: [96, 114, 162], moss: [22, 34, 42], mossAmount: 0.62
    };
    const bushes = (x, y, width, height, options = {}) => paintLeaves(painter, {
        x, y, width, height, clumps: Math.round(8 + width * height / 500), leaf: 2.5,
        dark: [15, 24, 36], middle: [30, 46, 54], light: [76, 100, 96], ground: 0.55,
        moon: [0.4, -0.85], ...options
    });
    // Solid all the way down. Only the clouds in front of it hide its foot.
    paintRock(painter, { ...rock, seed: 83, volume: 52, outline: [
        [398, 690], [418, 640], [450, 630], [484, 662], [530, 690], [620, 716], [690, 748], [726, 776], [724, 846], [704, 900],
        [716, 980], [740, 1070], [764, 1200], [110, 1200], [150, 1050], [204, 940], [262, 862], [330, 780]
    ] });

    // The yard all the houses stand on: level ground up to the edge of the cliff, held up by low walls
    // on both sides of the steps.
    paintRampart(painter, { from: [466, 768], to: [560, 779], height: 18, shade: 0.5, flare: 1 });
    paintRampart(painter, { from: [594, 779], to: [712, 767], height: 18, shade: 0.42, flare: 1 });
    paintGround(painter, [[462, 764], [472, 742], [500, 722], [560, 712], [622, 716], [660, 733], [694, 749], [714, 765], [680, 773],
        [596, 780], [560, 780], [510, 776]], { top: [70, 86, 104], bottom: [62, 80, 88], paving: 0.35 });
    // Worn paths between the doors and the steps.
    paintGround(painter, [[568, 736], [584, 734], [589, 743], [598, 751], [616, 756], [640, 758], [650, 761], [640, 766], [616, 768],
        [600, 772], [595, 779], [563, 779], [558, 773], [546, 770], [532, 768], [530, 764], [544, 761], [556, 756], [563, 747]],
        { top: [104, 114, 156], bottom: [108, 118, 160], paving: 1 });
    const house = {
        pitch: 0.3, yaw: -0.42, tile: 4.6, bay: 12, overhang: 9, lift: 6, storeyHeight: 24, roofHeight: 24, depth: 40, lit: 0.4,
        colors: { roofLight: [104, 132, 174], roofDark: [26, 36, 58] }
    };
    paintBuilding(painter, {
        ...house, x: 560, y: 682, width: 54, depth: 54, storeys: 4, shrink: 0.84, storeyHeight: 27, roofHeight: 27, overhang: 11,
        top: "spire", pitch: 0.2, yaw: -0.5, lit: 0.45, balcony: true
    });
    bushes(480, 672, 80, 56);
    paintBuilding(painter, { ...house, x: 530, y: 716, width: 92, storeyHeight: 28 });
    paintBuilding(painter, { ...house, x: 608, y: 716, width: 58, lit: 0.8 });
    const small = { ...house, base: 6, slope: 0.03 };
    paintBuilding(painter, { ...small, x: 512, y: 755, width: 58, depth: 32, storeyHeight: 23, lit: 0.6 });
    paintBuilding(painter, { ...small, x: 664, y: 755, width: 40, depth: 26, storeyHeight: 21, roofHeight: 19, overhang: 8, lit: 0.7 });
    // A low fence along the edge of the cliff.
    const fence = { height: 9, spacing: 15, scale: 0.34 };
    paintFence(painter, { ...fence, points: [[464, 765], [510, 775], [558, 779]] });
    paintFence(painter, { ...fence, points: [[597, 779], [680, 772], [712, 765]] });
    paintLight(painter, 566, 700, 60, WARM, 0.22);
    bushes(574, 722, 40, 40, { lamp: { x: 566, y: 716, radius: 30 }, warm: [196, 156, 84] });

    paintPagodaPath(painter);
    [[446, 690, 60, 70], [440, 760, 70, 60], [500, 782, 90, 36], [470, 830, 70, 50], [640, 778, 90, 36], [690, 790, 50, 44],
        [650, 830, 90, 60], [612, 796, 60, 44], [636, 890, 60, 60], [500, 830, 60, 50], [410, 800, 50, 60]].forEach(place => bushes(...place));

    // Buttresses standing out from it on both sides of the causeway.
    const buttress = { ...rock, volume: 24, contrast: 1.15, mossAmount: 0.42 };
    paintRock(painter, { ...buttress, seed: 90, outline: [
        [196, 1200], [206, 1040], [236, 960], [266, 918], [292, 930], [322, 990], [352, 1080], [372, 1200]
    ] });
    paintRock(painter, { ...buttress, seed: 91, outline: [
        [322, 1200], [330, 1010], [350, 920], [376, 866], [398, 880], [424, 950], [448, 1050], [460, 1200]
    ] });
    paintRock(painter, { ...buttress, seed: 89, mossAmount: 0.3, outline: [
        [440, 880], [456, 830], [478, 826], [506, 880], [534, 950], [560, 1050], [590, 1200], [412, 1200], [420, 1000]
    ] });
    paintRock(painter, { ...buttress, seed: 92, outline: [
        [668, 1200], [656, 1060], [650, 980], [668, 920], [690, 896], [708, 930], [728, 1010], [748, 1090], [768, 1200]
    ] });
    [[470, 842, 50, 26], [520, 930, 40, 40], [384, 880, 44, 26], [268, 926, 50, 26], [310, 880, 90, 50], [350, 830, 70, 50], [692, 904, 44, 28],
        [676, 950, 36, 44], [244, 990, 40, 44], [400, 960, 44, 50], [496, 1010, 50, 50], [724, 1030, 40, 44], [326, 1040, 50, 50]]
        .forEach(place => bushes(...place));
    paintHaze(painter, [52, 68, 124], [[560, 0.14], [760, 0.18], [920, 0.32], [1100, 0.55]]);
}

// ===== THE TERRACE, WITH THE PINE BESIDE IT =====
function paintPine(painter) {
    const pad = (x, y, width, height) => paintNeedles(painter, {
        x, y, width, height, dark: [10, 20, 28], middle: [26, 50, 50], light: [92, 130, 112]
    });
    // Branches at the back, the trunk, then cushions of needles over the branches.
    pad(806, 868, 70, 18);
    pad(868, 878, 74, 18);
    paintBranch(painter, [[832, 932], [858, 918], [884, 922], [912, 940], [944, 946]], 8, 2);
    paintBranch(painter, [[824, 916], [804, 906], [782, 908], [764, 902]], 6, 1.6);
    paintBranch(painter, [[830, 902], [850, 888], [872, 890], [892, 884]], 6, 1.6);
    paintBranch(painter, [[826, 980], [828, 966], [836, 948], [828, 924], [824, 902], [834, 880], [830, 858]], 17, 4);
    // Roots gripping the rock.
    paintBranch(painter, [[824, 968], [812, 978], [796, 982], [784, 994]], 8, 1.5);
    paintBranch(painter, [[830, 968], [844, 978], [856, 980], [868, 992]], 8, 1.5);
    paintLeaves(painter, {
        x: 828, y: 988, width: 70, height: 20, clumps: 12, leaf: 2.2, dark: [16, 28, 32], middle: [32, 52, 50], light: [84, 112, 96], ground: 0.5
    });
    pad(832, 862, 92, 26);
    pad(774, 902, 66, 17);
    pad(802, 890, 62, 17);
    pad(886, 890, 76, 20);
    pad(850, 902, 58, 15);
    pad(884, 924, 66, 17);
    pad(938, 944, 76, 19);
    pad(906, 936, 44, 12);
    pad(790, 912, 44, 12);
}

// The terrace is seen at an angle: on the ground, one direction runs along the long fence and
// the other one along the short piece at its corner. Both are given per unit to the right.
const ALONG = -0.245;
const ACROSS = 0.76;
const TERRACE_CORNER = [1304, 994];     // where its near edge meets the top of the steps

// Below the near edge: a stone wall with shrubs at its foot, and steps going down along it.
function paintTerraceSteps(painter) {
    const { ctx, random } = painter;
    const [cornerX, cornerY] = TERRACE_CORNER;
    const edgeAt = x => cornerY + (x - cornerX) * ALONG;
    const LEFT = 900;
    const DEEP = 200;

    const wall = ctx.createLinearGradient(0, cornerY, 0, cornerY + 110);
    wall.addColorStop(0, "rgb(62, 70, 112)");
    wall.addColorStop(1, "rgb(22, 26, 52)");
    fillShape(ctx, [[LEFT, edgeAt(LEFT)], [cornerX, cornerY], [cornerX, cornerY + DEEP], [LEFT, edgeAt(LEFT) + DEEP]], wall);
    for (let row = 0; row < 7; row++) {     // courses of stone blocks
        const down = 14 + row * 13;
        strokeLine(ctx, [[LEFT, edgeAt(LEFT) + down], [cornerX, cornerY + down]], "rgba(18, 22, 48, 0.6)", 1.3);
        for (let x = LEFT + (row % 2) * 17; x < cornerX; x += 34) {
            strokeLine(ctx, [[x, edgeAt(x) + down], [x, edgeAt(x) + down + 13]], "rgba(18, 22, 48, 0.5)", 1.2);
        }
    }

    // Every step is a dark front under the edge of the one above it, then a moonlit tread.
    const STEPS = 9;
    const TREAD = 17;
    const RISE = 9;
    const LENGTH = 250;
    const edge = ([x, y]) => [[x, y], [x + LENGTH, y + LENGTH * ACROSS]];
    const band = (from, to, color) => fillShape(ctx, [...edge(from), ...edge(to).reverse()], color);
    let start = TERRACE_CORNER;
    for (let step = 0; step < STEPS; step++) {
        const foot = [start[0], start[1] + RISE];
        const next = [foot[0] - TREAD, foot[1] - TREAD * ALONG];
        const depth = step / STEPS;
        band(start, foot, css(mix([42, 48, 84], [24, 28, 54], depth)));
        band(foot, next, css(mix([116, 128, 178], [70, 80, 126], depth)));
        strokeLine(ctx, edge([foot[0], foot[1] + 0.8]), "rgba(20, 24, 52, 0.55)", 1.6);     // shade in the corner
        strokeLine(ctx, edge(next), css(mix([186, 200, 242], [104, 116, 164], depth)), 1.7);
        for (let crack = 0; crack < 3; crack++) {
            const across = random.range(12, 100);
            const x = foot[0] + across;
            const y = foot[1] + across * ACROSS;
            strokeLine(ctx, [[x, y], [x - TREAD, y - TREAD * ALONG]], "rgba(44, 52, 92, 0.45)", 1);
        }
        start = next;
    }

    const shrub = { clumps: 14, leaf: 2.8, dark: [12, 24, 28], middle: [30, 54, 48], light: [80, 112, 92], ground: 0.6 };
    paintLeaves(painter, { ...shrub, x: 1150, y: 1080, width: 120, height: 44 });
    paintLeaves(painter, { ...shrub, x: 1080, y: 1098, width: 110, height: 40 });
}

// The curb along the edge, ending in a stone lantern on the corner.
function paintTerraceCurb(painter) {
    const { ctx } = painter;
    const [cornerX, cornerY] = TERRACE_CORNER;
    const LEFT = 900;
    const line = down => [[LEFT, cornerY + (LEFT - cornerX) * ALONG + down], [cornerX, cornerY + down]];
    strokeLine(ctx, line(6), "rgb(28, 32, 62)", 9);
    strokeLine(ctx, line(1), "rgb(92, 104, 154)", 8);
    strokeLine(ctx, line(-2), "rgb(182, 196, 240)", 1.8);

    // A slab seen from the same angle as the floor: left front, right front and top.
    const slab = (x, y, half, thick, light) => {
        const left = [x - half, y - half * 0.1];
        const front = [x + half * 0.1, y + half * 0.4];
        const right = [x + half, y - half * 0.12];
        const back = [x - half * 0.1, y - half * 0.5];
        const lower = ([px, py]) => [px, py + thick];
        fillShape(ctx, [left, front, lower(front), lower(left)], css(mix([28, 32, 60], [104, 116, 164], light)));
        fillShape(ctx, [front, right, lower(right), lower(front)], css(mix([28, 32, 60], [70, 78, 120], light)));
        fillShape(ctx, [left, front, right, back], css(mix([40, 46, 80], [150, 164, 212], light)));
    };
    const x = cornerX - 4;
    const y = cornerY - 3;
    slab(x, y, 17, 6, 1);
    slab(x, y - 6, 12, 5, 0.9);
    // The lit chamber between its corner posts.
    fillShape(ctx, [[x - 7, y - 21], [x + 7, y - 21], [x + 7, y - 8], [x + 1, y - 5], [x - 7, y - 8]], "rgb(255, 208, 122)");
    [-7, 1, 7].forEach(post => strokeLine(ctx, [[x + post, y - 21], [x + post, y - (post === 1 ? 5 : 8)]], "rgb(40, 40, 66)", 2));
    // Its roof, curling up at the corners.
    ctx.beginPath();
    ctx.moveTo(x - 21, y - 24);
    ctx.quadraticCurveTo(x - 8, y - 27, x - 2, y - 39);
    ctx.lineTo(x + 2, y - 39);
    ctx.quadraticCurveTo(x + 8, y - 27, x + 21, y - 24);
    ctx.quadraticCurveTo(x + 10, y - 19, x + 1, y - 17);
    ctx.quadraticCurveTo(x - 10, y - 19, x - 21, y - 24);
    const roof = ctx.createLinearGradient(x - 20, 0, x + 20, 0);
    roof.addColorStop(0, "rgb(112, 124, 172)");
    roof.addColorStop(0.5, "rgb(58, 64, 102)");
    roof.addColorStop(1, "rgb(34, 38, 68)");
    ctx.fillStyle = roof;
    ctx.fill();
    strokeLine(ctx, [[x + 1, y - 38], [x + 1, y - 18]], "rgba(20, 24, 50, 0.6)", 1.2);
    strokeLine(ctx, [[x, y - 39], [x, y - 46]], "rgb(74, 82, 124)", 3);
    paintLight(painter, x, y - 14, 66, WARM, 0.6);
}

function paintTerrace(painter) {
    const { ctx, random } = painter;
    paintRock(painter, {
        seed: 97, light: [-0.55, -0.8], volume: 26, contrast: 1.2, grain: 0.02, rough: 14, mossAmount: 0.3,
        shadow: [16, 20, 40], middle: [46, 54, 84], lit: [132, 146, 190], moss: [22, 36, 36],
        outline: [[704, 1180], [722, 1050], [748, 994], [786, 970], [834, 962], [874, 978], [902, 1020], [930, 1180]]
    });
    paintPine(painter);

    paintTerraceSteps(painter);

    // Stone floor, laid in square slabs.
    const [cornerX, cornerY] = TERRACE_CORNER;
    const floor = [[660, 1102], [1246, 958], [1180, 906], [1440, 849], [1520, 914], [1700, 914], [1700, 1180],
        [cornerX + (1180 - cornerY) / ACROSS, 1180], TERRACE_CORNER, [660, cornerY + (660 - cornerX) * ALONG]];
    const wash = ctx.createLinearGradient(900, 1080, 1420, 900);
    wash.addColorStop(0, "rgb(96, 110, 164)");
    wash.addColorStop(0.5, "rgb(112, 126, 178)");
    wash.addColorStop(1, "rgb(86, 88, 126)");
    fillShape(ctx, floor, wash);
    ctx.save();
    ctx.beginPath();
    floor.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.clip();
    for (let i = 0; i < 520; i++) {         // moonlight pooling on worn slabs
        const x = random.range(660, 1700);
        const y = random.range(866, 1140);
        ctx.fillStyle = noise(x * 0.012, y * 0.03) > 0.5 ? "rgba(168, 186, 236, 0.1)" : "rgba(30, 36, 78, 0.12)";
        ctx.beginPath();
        ctx.ellipse(x, y, random.range(8, 40), random.range(2, 6), -0.24, 0, Math.PI * 2);
        ctx.fill();
    }
    const joint = (points, dark = 0.55) => {
        strokeLine(ctx, points, `rgba(34, 40, 82, ${dark})`, 1.8);
        strokeLine(ctx, points.map(([x, y]) => [x, y + 1.6]), "rgba(178, 194, 240, 0.22)", 1);
    };
    for (let row = -5; row < 8; row++) {
        const y = cornerY + row * 33;
        joint([[600, y + (600 - cornerX) * ALONG], [1720, y + (1720 - cornerX) * ALONG]]);
    }
    for (let x = 420; x < 1720; x += 66) joint([[x, 840], [x + 500, 840 + 500 * ACROSS]]);
    paintLight({ ctx }, 1440, 960, 190, [255, 190, 104], 0.36, ctx);
    ctx.restore();

    // The edge of the terrace and its fence.
    const beam = (points) => {
        strokeLine(ctx, points.map(([x, y]) => [x, y + 9]), "rgb(28, 18, 38)", 12);
        strokeLine(ctx, points, "rgb(96, 34, 46)", 7);
    };
    // It turns the corner behind the gate house and comes back to it.
    beam([[1180, 908], [1440, 851], [1520, 916]]);
    paintFence(painter, { points: [[1184, 902, 0.8], [1438, 846, 0.7], [1518, 911, 0.8]], height: 36, spacing: 46, scale: 0.85 });
    beam([[1180, 908], [1248, 960]]);
    paintFence(painter, { points: [[1184, 902, 0.8], [1250, 958, 0.95]], height: 38, spacing: 72, scale: 0.9 });
    beam([[660, 1104], [1248, 960]]);
    paintFence(painter, { points: [[640, 1102, 1.15], [1250, 956, 0.95]], height: 40, spacing: 68 });

    paintTerraceCurb(painter);
}

// ===== THE ROOFS IN FRONT =====
// In two layers, with a courtyard between them where the big tree grows.
const HALL = {
    pitch: 0.46, detail: true, tile: 13, bay: 46, overhang: 44, lift: 26, finial: 25, lit: 1, storeyHeight: 100,
    colors: { roofDark: [16, 18, 34], roofLight: [104, 114, 156], ridge: [66, 70, 98], wall: [60, 28, 38], column: [150, 40, 44] }
};

// Lamplight falling on whatever is around it.
function spillLight(painter, x, y, radius, strength) {
    const { ctx } = painter;
    paintLight(painter, x, y, radius, WARM, strength);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    paintLight(painter, x, y, radius, [150, 92, 36], strength * 0.7, ctx);
    ctx.restore();
}

const hazeRooftops = painter => paintHaze(painter, [40, 46, 96], [[240, 0.22], [620, 0.1], [1000, 0], [1180, 0]]);

function paintGreatHall(painter) {
    // The great hall, top right: a wide lower storey on a stone footing, and the lit hall above it.
    // Its front faces the lower left. It reaches from below our eyes to above them, so its floors
    // drop towards us while its ridge climbs.
    paintBuilding(painter, {
        ...HALL, x: 2160, y: 905, width: 640, depth: 300, yaw: -0.5, horizon: 400, distance: 1150, storeys: 2, shrink: 0.8,
        storeyHeight: 128, roofHeight: 160, overhang: 62, lift: 30, base: 165, slope: 0.03, lit: 0.55, bay: 58,
        finial: 30, gallery: [{ at: -212, half: 66 }, { at: -62, half: 70 }], arch: { at: -62, half: 118, rise: 46 }
    });
    hazeRooftops(painter);
}

function paintGateHouse(painter) {
    const { ctx } = painter;
    // The gate house: a lit gallery one floor up, on pillars that stand on the terrace. Like the hall next to it, it
    // turns its gable to the lower left.
    spillLight(painter, 1420, 1040, 120, 0.3);
    spillLight(painter, 1690, 1040, 130, 0.35);
    ctx.save();
    ctx.shadowColor = "rgba(12, 14, 40, 0.8)";
    ctx.shadowBlur = 14 * painter.scale;
    fillShape(ctx, [[1346, 988], [1568, 1140], [1850, 1010], [1600, 900]], "rgba(12, 14, 40, 0.55)");
    ctx.restore();
    paintBuilding(painter, {
        ...HALL, x: 1596, y: 1000, width: 280, depth: 290, yaw: 0.68, horizon: 400, distance: 1300, storeyHeight: 106, roofHeight: 104, overhang: 46,
        plinth: { steps: 3, rise: 7, tread: 11 }, undercroft: { height: 82, inset: 26 }, balcony: true, bay: 40, bright: 0.85, windows: [0.22, 0.54]
    });
    hazeRooftops(painter);
}

// The hall with the red gable. It stands in front of the tree and hides the ground it grows from.
function paintGableHall(painter) {
    paintBuilding(painter, {
        ...HALL, x: 2022, y: 1054, width: 380, depth: 380, yaw: 0.84, horizon: 400, distance: 2000, storeyHeight: 165, roofHeight: 205,
        overhang: 62, lift: 34, bay: 60, tile: 14, finial: 32, bright: 0.72, windows: [0.18, 0.62]
    });

    hazeRooftops(painter);
}

// A little roof at the very bottom, right in front of us.
function paintNearRoof(painter) {
    paintBuilding(painter, {
        ...HALL, x: 1742, y: 1166, width: 230, depth: 150, yaw: -0.7, pitch: 0.5, storeyHeight: 60, roofHeight: 100, overhang: 40, tile: 11, finial: 16,
        colors: { ...HALL.colors, roofDark: [18, 28, 48], roofLight: [104, 138, 178] }
    });
    hazeRooftops(painter);
}

const TREE = { dark: [14, 24, 26], middle: [38, 58, 46], light: [108, 130, 128], warm: [232, 178, 82], leaf: 3.6 };

function paintBigTree(painter) {
    const wood = (points, thick, thin) => paintBranch(painter, points, thick, thin, {
        bark: [36, 30, 38], shine: [186, 134, 88], side: 1
    });
    // Side branches first, so the trunk covers where they start. It comes up from the courtyard;
    // the front roof hides its lowest part.
    wood([[1866, 800], [1850, 752], [1812, 712], [1770, 696], [1730, 690]], 13, 3);
    wood([[1844, 744], [1804, 738], [1762, 754], [1726, 756]], 8, 2.5);
    wood([[1868, 790], [1852, 720], [1834, 664], [1844, 606]], 14, 4);
    wood([[1890, 700], [1924, 668], [1962, 654]], 8, 2.5);
    wood([[1866, 960], [1864, 880], [1870, 820], [1868, 772], [1884, 712], [1906, 666], [1908, 616]], 27, 5);
    const lamp = { x: 1896, y: 736, radius: 150 };
    // Shrubs around its foot, peeking over the roof in front.
    paintLeaves(painter, { ...TREE, lamp, x: 1890, y: 822, width: 110, height: 50, clumps: 14 });
    paintLeaves(painter, { ...TREE, lamp, x: 1840, y: 606, width: 190, height: 110, clumps: 24 });
    paintLeaves(painter, { ...TREE, lamp, x: 1746, y: 684, width: 190, height: 110, clumps: 22 });
    paintLeaves(painter, { ...TREE, lamp, x: 1920, y: 640, width: 180, height: 100, clumps: 20 });
    paintLeaves(painter, { ...TREE, lamp, x: 1722, y: 752, width: 170, height: 80, clumps: 18 });
    paintLeaves(painter, { ...TREE, lamp, x: 1796, y: 776, width: 90, height: 44, clumps: 9 });
    paintLight(painter, 1890, 740, 110, WARM, 0.22);
}

function paintNearBush(painter) {
    const lamp = { x: 1990, y: 1030, radius: 170 };
    paintLeaves(painter, { ...TREE, lamp, leaf: 4.4, x: 2180, y: 940, width: 280, height: 210, clumps: 34 });
    paintLeaves(painter, { ...TREE, lamp, leaf: 4.4, x: 2090, y: 1060, width: 260, height: 190, clumps: 34 });
    paintLeaves(painter, { ...TREE, lamp, leaf: 4.4, x: 2290, y: 1050, width: 280, height: 240, clumps: 34 });
}

function paintShrubs(painter) {
    const lamp = { x: 1530, y: 1010, radius: 130 };
    paintLeaves(painter, { ...TREE, lamp, x: 1546, y: 1086, width: 130, height: 62, clumps: 22 });
}

// ===== EVERYTHING, BACK TO FRONT =====
// Layers slide past each other when the camera moves. So whatever stands on something has to share
// its depth, or it floats: everything on the terrace is at ON_TERRACE. At the same depth, the order
// of the list decides what is in front.
// sway: how far the wind bends a layer (plants only), around the point it grows from.
// isSoft: has nothing on it that would get sharper when zoomed in.
export const ON_TERRACE = 0.82;
const LAYERS = [
    { name: "sky", depth: 0, box: [-200, -90, 2440, 1180], paint: paintSkyLayer, detail: 0.7, isSoft: true },
    { name: "horizon", depth: 0.08, box: [360, 430, 1050, 670], paint: paintHorizon, detail: 0.7, isSoft: true },
    { name: "massif", depth: 0.2, box: [-180, 40, 2420, 900], paint: paintMassif, detail: 0.75 },
    { name: "palace", depth: 0.38, box: [980, 10, 1950, 900], paint: paintPalace },
    { name: "crags", depth: 0.385, box: [1310, 320, 1790, 860], paint: paintCrags },
    { name: "plateau", depth: 0.43, box: [700, 320, 1650, 980], paint: paintPlateau },
    { name: "island", depth: 0.62, box: [100, 530, 790, 1190], paint: paintIsland },
    { name: "great hall", depth: ON_TERRACE, box: [1640, 220, 2440, 1190], paint: paintGreatHall },
    { name: "terrace", depth: ON_TERRACE, box: [630, 770, 1710, 1180], paint: paintTerrace },
    { name: "gate house", depth: ON_TERRACE, box: [1290, 640, 1960, 1180], paint: paintGateHouse },
    { name: "tree", depth: ON_TERRACE, box: [1610, 530, 2040, 970], paint: paintBigTree, sway: 0.01, pivot: [1868, 900] },
    { name: "gable hall", depth: ON_TERRACE, box: [1600, 600, 2440, 1190], paint: paintGableHall },
    { name: "shrubs", depth: ON_TERRACE, box: [1390, 1010, 1700, 1180], paint: paintShrubs, sway: 0.02, pivot: [1546, 1120] },
    { name: "near roof", depth: 1, box: [1540, 920, 2000, 1190], paint: paintNearRoof },
    { name: "bush", depth: 1.06, box: [1920, 800, 2450, 1200], paint: paintNearBush, sway: 0.016, pivot: [2200, 1200] }
];

const pause = () => new Promise(resolve => setTimeout(resolve));

function createLayerPainter(index, scale, options) {
    const { box: [x, y, right, bottom], detail = 1 } = LAYERS[index];
    return createPainter({ x, y, width: right - x, height: bottom - y }, scale * detail, 100 + index, options);
}

// Paints one part of a layer again, larger: for a sharp picture when zoomed in. Runs in a worker
// (sharpen_worker.js). rocks: the layer's rocks as paintScene has already worked them out.
export function paintCrop(index, scale, crop, cropScale, rocks) {
    const painter = createLayerPainter(index, scale, { crop, cropScale, cache: rocks });
    LAYERS[index].paint(painter);
    return [painter.ctx, painter.glow].map(({ canvas }) => canvas.transferToImageBitmap());
}

// Paints it all. Rests after every layer, so the page stays responsive meanwhile.
export async function paintScene(scale, onProgress) {
    const layers = [];
    for (const [index, { paint, ...layer }] of LAYERS.entries()) {
        onProgress(index / (LAYERS.length + 1));
        await pause();
        const painter = createLayerPainter(index, scale);
        paint(painter);
        const { x, y, width, height } = painter;
        layers.push({
            ...layer, index, x, y, width, height,
            image: painter.ctx.canvas, glow: painter.glow.canvas, rocks: painter.cache, phase: index * 1.7
        });
    }
    onProgress(LAYERS.length / (LAYERS.length + 1));
    await pause();

    const fogs = {
        pale: createFog({ color: [70, 98, 168], light: [156, 186, 238], seed: 3 }),
        blue: createFog({ color: [52, 70, 130], light: [112, 140, 206], seed: 11, cover: 0.38 }),
        violet: createFog({ color: [54, 58, 116], light: [128, 134, 200], seed: 23, cover: 0.36 })
    };
    // Banks of fog between the layers. y is the middle; speed is in units per second.
    const fogBanks = [
        { image: fogs.pale, depth: 0.1, y: 300, height: 300, width: 1500, speed: 5, alpha: 0.32 },
        { image: fogs.pale, depth: 0.14, y: 610, height: 260, width: 1250, speed: 7, alpha: 0.85 },
        { image: fogs.blue, depth: 0.27, y: 760, height: 460, width: 1500, speed: -6, alpha: 0.95 },
        { image: fogs.violet, depth: 0.4, y: 800, height: 420, width: 1400, speed: 10, alpha: 1 },
        { image: fogs.pale, depth: 0.42, y: 700, height: 200, width: 1100, speed: 15, alpha: 0.5 },
        { image: fogs.violet, depth: 0.55, y: 960, height: 400, width: 1350, speed: -11, alpha: 1 },
        { image: fogs.pale, depth: 0.56, y: 850, height: 170, width: 900, speed: 18, alpha: 0.45 },
        { image: fogs.blue, depth: 0.72, y: 1070, height: 330, width: 1300, speed: 20, alpha: 0.9 }
    ];
    // Each one falls from the middle of its upper edge to the middle of its lower one.
    const waterfalls = [
        { depth: 0.382, from: [1600, 540], to: [1540, 750], topWidth: 36, bottomWidth: 92, speed: 0.17, alpha: 0.9 },
        { depth: 0.382, from: [1698, 548], to: [1640, 762], topWidth: 38, bottomWidth: 100, speed: 0.15, alpha: 0.9 }
    ];
    // Billows of mist: behind the far bridge, around the feet of the waterfalls and against the
    // mountain.
    const mists = [
        { depth: 0.19, x: 1850, y: 330, size: 420, alpha: 0.5 },
        // In the gap between the castle wall and the misty tower, on both sides of the wall's end.
        { depth: 0.25, x: 1846, y: 322, size: 290, alpha: 0.9, isCloud: true }, { depth: 0.25, x: 1965, y: 314, size: 260, alpha: 0.7, isCloud: true },
        { depth: 0.383, x: 1852, y: 356, size: 220, alpha: 0.85, isCloud: true }, { depth: 0.383, x: 1862, y: 424, size: 230, alpha: 0.65, isCloud: true },
        // Below that, beside the great hall: this part only comes into view when the camera moves.
        { depth: 0.383, x: 1890, y: 500, size: 330, alpha: 0.9 }, { depth: 0.383, x: 1900, y: 620, size: 380, alpha: 0.9 },
        { depth: 0.383, x: 1880, y: 478, size: 270, alpha: 0.85, isCloud: true }, { depth: 0.383, x: 1905, y: 566, size: 300, alpha: 0.85, isCloud: true },
        { depth: 0.383, x: 1870, y: 664, size: 320, alpha: 0.75, isCloud: true },
        { depth: 0.39, x: 1560, y: 760, size: 330, alpha: 0.75 }, { depth: 0.39, x: 1690, y: 770, size: 340, alpha: 0.7 },
        { depth: 0.44, x: 1480, y: 760, size: 330, alpha: 0.75 }, { depth: 0.44, x: 1370, y: 800, size: 340, alpha: 0.7 },
        { depth: 0.44, x: 1240, y: 850, size: 330, alpha: 0.6 }, { depth: 0.44, x: 1600, y: 820, size: 360, alpha: 0.6 },
        // Thick cloud around the pagoda's mountain: some behind it, the rest climbing its left slope
        // almost up to the houses and hiding its foot.
        { depth: 0.61, x: 640, y: 690, size: 230, alpha: 0.5, isCloud: true }, { depth: 0.61, x: 380, y: 650, size: 340, alpha: 0.6 },
        { depth: 0.63, x: 150, y: 870, size: 460, alpha: 0.95 }, { depth: 0.63, x: 270, y: 800, size: 380, alpha: 0.75 },
        { depth: 0.63, x: 384, y: 752, size: 260, alpha: 0.5 }, { depth: 0.63, x: 260, y: 940, size: 460, alpha: 0.95 },
        { depth: 0.63, x: 420, y: 960, size: 400, alpha: 0.75 }, { depth: 0.63, x: 540, y: 1050, size: 420, alpha: 0.85 },
        { depth: 0.63, x: 740, y: 1000, size: 340, alpha: 0.8 }, { depth: 0.63, x: 724, y: 880, size: 240, alpha: 0.55 },
        { depth: 0.63, x: 210, y: 850, size: 360, alpha: 0.6, isCloud: true }, { depth: 0.63, x: 330, y: 930, size: 380, alpha: 0.6, isCloud: true },
        { depth: 0.63, x: 470, y: 1030, size: 360, alpha: 0.6, isCloud: true }, { depth: 0.63, x: 720, y: 1010, size: 300, alpha: 0.55, isCloud: true },
        { depth: 0.44, x: 1430, y: 870, size: 380, alpha: 0.7 }, { depth: 0.425, x: 660, y: 680, size: 260, alpha: 0.55 },
        { depth: 0.44, x: 730, y: 880, size: 280, alpha: 0.55 }
    ];
    return {
        layers, fogBanks, waterfalls, mists,
        water: createWaterfall(),
        spray: createSpray(),
        cloud: createCloud(),
        rays: [createRays(384, [150, 196, 255], 1.3), createRays(384, [150, 196, 255], 7.7)],
        lantern: createLanternImages(),
        stars: createStars()
    };
}

function createStars() {
    const random = createRandom(77);
    return Array.from({ length: 150 }, () => {
        // Most of them in the clearing around the moon.
        const angle = random() * Math.PI * 2;
        const distance = 60 + random() ** 0.7 * 420;
        return {
            x: MOON.x - 60 + Math.cos(angle) * distance,
            y: MOON.y + 20 + Math.sin(angle) * distance * 0.55,
            size: random.range(0.5, 1.5),
            speed: random.range(0.6, 2.2),
            phase: random() * Math.PI * 2
        };
    }).filter(({ y }) => y > -40 && y < 440);
}

// ===== SKY LANTERN =====
// Painted once, large enough to stay sharp when zoomed in: the paper, and separately the light it
// gives off.
export const LANTERN = { width: 160, height: 220 };
const LANTERN_DETAIL = 2.5;

function createLanternImages() {
    const paper = createCanvas(LANTERN.width * LANTERN_DETAIL, LANTERN.height * LANTERN_DETAIL);
    const ctx = paper.getContext("2d");
    ctx.scale(LANTERN_DETAIL, LANTERN_DETAIL);
    const outline = new Path2D("M40 34 Q80 14 120 34 Q140 74 124 122 Q114 158 100 176 Q80 184 60 176 Q46 158 36 122 Q20 74 40 34 Z");
    const wash = ctx.createLinearGradient(0, 20, 0, 180);
    wash.addColorStop(0, "rgb(168, 62, 52)");
    wash.addColorStop(0.35, "rgb(226, 104, 58)");
    wash.addColorStop(0.68, "rgb(255, 176, 78)");
    wash.addColorStop(1, "rgb(255, 232, 150)");
    ctx.fillStyle = wash;
    ctx.fill(outline);
    ctx.save();
    ctx.clip(outline);
    ctx.globalCompositeOperation = "lighter";
    paintLight({ ctx }, 80, 150, 82, [255, 214, 120], 0.8, ctx);
    ctx.globalCompositeOperation = "source-over";
    // Moonlight on its left shoulder, shade on the right, and the folds of the paper.
    const side = ctx.createLinearGradient(24, 0, 136, 0);
    side.addColorStop(0, "rgba(255, 224, 206, 0.34)");
    side.addColorStop(0.3, "rgba(255, 224, 206, 0)");
    side.addColorStop(0.65, "rgba(110, 24, 34, 0)");
    side.addColorStop(1, "rgba(110, 24, 34, 0.5)");
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, LANTERN.width, LANTERN.height);
    ctx.strokeStyle = "rgba(140, 46, 34, 0.38)";
    ctx.lineWidth = 2;
    [[62, 52], [98, 108]].forEach(([top, bend]) => {
        ctx.beginPath();
        ctx.moveTo(top, 22);
        ctx.quadraticCurveTo(bend, 90, lerp(top, 80, 0.3), 180);
        ctx.stroke();
    });
    ctx.restore();
    // The open bottom, with the flame inside.
    ctx.fillStyle = "rgb(150, 72, 34)";
    ctx.beginPath();
    ctx.ellipse(80, 176, 21, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgb(255, 250, 214)";
    ctx.beginPath();
    ctx.ellipse(80, 171, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const light = createCanvas(256, 256);
    const lightCtx = light.getContext("2d");
    paintLight({ ctx: lightCtx }, 128, 128, 128, [255, 150, 62], 0.62, lightCtx);
    return { paper, light };
}
