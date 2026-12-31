// ---------------------------------------------------------------------------
// Scenery - the buildings. Each one is a small 3D model (boxes and curved roofs) that gets
// projected onto the layer at its own angle, so near roofs are seen from above while the
// palace is seen nearly straight on.
//
// Inside a building, X runs along its front, Y goes up and Z comes towards the visitor.
// ---------------------------------------------------------------------------
import { lerp, clamp, mix, css, fillShape, strokeLine, coverLights, coverLightsAlong, paintLight } from "./paint.js";

export const PALETTE = {
    roofDark: [24, 30, 54],
    roofLight: [112, 134, 188],
    ridge: [58, 66, 100],
    wall: [58, 34, 52],
    column: [128, 42, 48],
    trim: [66, 34, 46],
    stone: [108, 112, 152],
    gold: [214, 168, 88],
    window: [255, 206, 112],
    windowOff: [34, 38, 66]
};

// Where the moonlight comes from: the left, above, a little from the front.
const LIGHT = [-0.68, 0.6, 0.42];

// yaw turns the building: above 0 its front faces right and its left end shows, below 0 its front
// faces left and its right end shows. There are two ways to look at it:
//   pitch      how far above it we are; lines stay parallel
//   horizon    real perspective: the height on the canvas that is level with our eyes. What is
//              above it is seen from below, and the nearer end looks bigger. distance: how far
//              away it is; smaller = stronger perspective
function createProjector({ x, y, scale = 1, yaw = 0.4, pitch = 0.2, horizon = null, distance = 900 }) {
    const turnCos = Math.cos(yaw);
    const turnSin = Math.sin(yaw);
    const up = Math.cos(pitch) * scale;
    const towards = Math.sin(pitch) * scale;
    const project = (px, py, pz) => {
        const across = scale * (px * turnCos + pz * turnSin);
        const near = pz * turnCos - px * turnSin;
        if (horizon === null) return [x + across, y - py * up + near * towards];
        const zoom = distance / (distance - near * scale);
        return [x + across * zoom, horizon + (y - py * scale - horizon) * zoom];
    };
    project.facesUs = Math.abs(turnSin) < 0.6;  // its front more than its end
    // Whether something at this height is seen from below.
    project.isAbove = py => horizon !== null && y - py * scale < horizon;
    project.side = yaw >= 0 ? -1 : 1;           // the end of the building that can be seen
    // How much light a surface gets, from the direction it faces.
    project.shade = (nx, ny, nz) => clamp(
        0.24 + 0.86 * Math.max(0, (nx * turnCos + nz * turnSin) * LIGHT[0] + ny * LIGHT[1]
            + (nz * turnCos - nx * turnSin) * LIGHT[2]));
    project.scale = scale;
    return project;
}

// ===== ROOFS =====
// A curved roof from its eaves (half sizes a, b) to its top (a2, b2). With a gable (0-1) the
// ends stop that far up and turn into an upright triangle.
function paintRoof(painter, project, {
    a, b, a2, b2, bottom, height, lift, gable = 0, colors, tile, finial = 0, detail, wall, arch = null
}) {
    const { ctx } = painter;
    const { scale, side } = project;
    const CURVE = 1.5;                          // flat at the eaves, steep at the top
    const STEPS = 10;
    const halfX = v => gable ? lerp(a, a2, Math.min(1, v / gable)) : lerp(a, a2, v);
    const halfZ = v => lerp(b, b2, v);
    const getY = (u, v) => bottom + height * v ** CURVE + lift * Math.abs(u) ** 4 * (1 - v) ** 3;
    const front = (px, v, dir = 1) => project(px, getY(px / (halfX(v) || 1), v), halfZ(v) * dir);
    const end = (pz, v, dir = side) => project(halfX(v) * dir, getY(pz / (halfZ(v) || 1), v), pz);
    const steps = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
    const across = steps.map(share => share * 2 - 1);
    const endTop = gable || 1;

    const tint = shade => mix(colors.roofDark, colors.roofLight, shade);
    const fillSlope = (points, shade) => {
        const ys = points.map(([, y]) => y);
        const wash = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
        wash.addColorStop(0, css(tint(shade * 0.52)));
        wash.addColorStop(0.6, css(tint(shade * 0.7)));
        wash.addColorStop(1, css(tint(shade)));
        coverLights(painter, points);
        fillShape(ctx, points, wash);
    };
    // Rows of tiles run straight down the slope and stop where they meet a ridge.
    const paintTiles = (half, halfAt, vTop, place, shade) => {
        const count = Math.max(4, Math.round(half * 2 / tile));
        const groove = css(mix(colors.roofDark, [0, 0, 0], 0.45), 0.75);
        const crest = css(tint(clamp(shade * 1.15 + 0.12)), 0.75);
        for (let i = 0; i <= count; i++) {
            const position = lerp(-half, half, i / count) * 0.995;
            const line = [];
            for (let step = 0; step <= STEPS; step++) {
                const v = step / STEPS * vTop;
                if (halfAt(v) < Math.abs(position)) break;
                line.push(place(position, v));
            }
            if (line.length < 2) continue;
            strokeLine(ctx, line, groove, tile * scale * 0.42);
            if (!detail) continue;
            const shift = tile * scale * 0.3;
            strokeLine(ctx, line.map(([x, y]) => [x - shift, y]), crest, tile * scale * 0.2);
        }
    };

    if (project.isAbove(bottom)) {
        // Seen from below: the underside of the eaves, from their edge to the top of the wall.
        const under = css(mix(colors.trim, [12, 10, 28], 0.55));
        const corner = (px, pz) => project(px, wall.top, pz);
        [
            [...across.map(u => front(u * a, 0)), corner(wall.halfX, wall.halfZ), corner(-wall.halfX, wall.halfZ)],
            [...across.map(u => end(u * b, 0)), corner(side * wall.halfX, wall.halfZ), corner(side * wall.halfX, -wall.halfZ)]
        ].forEach(shape => {
            coverLights(painter, shape);
            fillShape(ctx, shape, under);
        });
    } else if (project.facesUs) {
        // Of the slope at the back, only the curled-up corners show.
        fillShape(ctx, [
            ...across.map(u => front(u * a, 0, -1)),
            ...steps.map(v => front(halfX(v), v, -1)),
            ...steps.map(v => front(-halfX(1 - v), 1 - v, -1))
        ], css(tint(0.4)));
    }

    // The end that can be seen.
    const endShade = project.shade(side * 0.72, 0.69, 0);
    fillSlope([
        ...across.map(u => end(u * b, 0)),
        ...steps.map(v => end(halfZ(v * endTop), v * endTop)),
        ...steps.map(v => end(-halfZ((1 - v) * endTop), (1 - v) * endTop))
    ], endShade);
    paintTiles(b, halfZ, endTop, (pz, v) => end(pz, v), endShade);

    if (gable) {
        const triangle = [
            ...steps.map(t => end(-halfZ(lerp(gable, 1, t)), lerp(gable, 1, t))),
            ...steps.map(t => end(halfZ(lerp(1, gable, t)), lerp(1, gable, t)))
        ];
        coverLights(painter, triangle);
        fillShape(ctx, triangle, css(mix(colors.wall, colors.column, 0.35)));
        if (detail) {
            paintGableFrame(ctx, (t, share) => {
                const v = lerp(gable, 1, t);
                return end(halfZ(v) * share, v);
            }, scale, colors);
        }
        strokeLine(ctx, triangle, css(mix(colors.ridge, colors.roofLight, 0.35)), (detail ? 5 : 1.6) * scale);
    }

    // The front.
    const frontShade = project.shade(0, 0.69, 0.72);
    fillSlope([
        ...across.map(u => front(u * a, 0)),
        ...steps.map(v => front(halfX(v), v)),
        ...steps.map(v => front(-halfX(1 - v), 1 - v))
    ], frontShade);
    paintTiles(a, halfX, 1, (px, v) => front(px, v), frontShade);

    // Ridges, then the edge of the eaves with its row of tile ends.
    const ridge = css(colors.ridge);
    const shine = css(mix(colors.ridge, colors.roofLight, 0.75));
    const thick = (detail ? 6.5 : 2.2) * scale;
    const paintRidge = (points, width) => {
        coverLightsAlong(painter, points, width * 1.5);
        strokeLine(ctx, points, css(mix(colors.roofDark, [0, 0, 0], 0.4)), width * 1.5);
        strokeLine(ctx, points, ridge, width);
        strokeLine(ctx, points.map(([x, y]) => [x - width * 0.15, y - width * 0.35]), shine, width * 0.32);
    };
    [side, -side].forEach(dir => paintRidge(steps.map(v => front(halfX(v) * dir * 0.995, v)), thick * 0.8));
    paintRidge(steps.map(v => end(-halfZ(v * endTop), v * endTop)), thick * 0.8);

    [
        { edge: across.map(u => end(u * b, 0)), shade: endShade, half: b },
        { edge: across.map(u => front(u * a, 0)), shade: frontShade, half: a }
    ].forEach(({ edge, shade, half }) => {
        const drop = (detail ? 5 : 1.7) * scale;
        coverLightsAlong(painter, edge.map(([x, y]) => [x, y + drop * 0.7]), drop * 2.4);
        strokeLine(ctx, edge.map(([x, y]) => [x, y + drop * 1.1]), css(mix(colors.trim, [0, 0, 0], 0.35)), drop * 1.5);
        strokeLine(ctx, edge, css(tint(clamp(shade * 0.7 + 0.08))), drop);
        if (detail) {
            ctx.save();
            ctx.lineCap = "butt";
            ctx.setLineDash([tile * scale * 0.34, tile * scale * 0.4 * Math.max(0.6, half / a)]);
            strokeLine(ctx, edge.map(([x, y]) => [x, y + drop * 0.2]), css(tint(clamp(shade + 0.25))), drop * 0.75);
            ctx.restore();
        }
    });

    if (arch) paintArchedGable(painter, project, { ...arch, a, b, b2, bottom, height, curve: CURVE, colors, tile, tint });
    if (detail) paintBell(ctx, side < 0 ? end(-b, 0) : front(-a, 0), 11 * scale);       // at the left corner

    if (b2 < 1) {
        const top = [-1, -0.5, 0, 0.5, 1].map(u => project(u * a2, bottom + height + Math.abs(u) ** 3 * lift * 0.3, 0));
        paintRidge(top, thick * 1.25);
        if (finial) {
            paintFinial(ctx, top[0], top[1], finial * scale, colors);
            paintFinial(ctx, top[4], top[3], finial * scale, colors);
        }
    }
}

// The curled fish tail at both ends of a ridge: bronze on a tiled foot. It sits on the end of
// the ridge and leans along with it; "inner" is the next point of the ridge.
function paintFinial(ctx, [x, y], [innerX, innerY], size, colors) {
    const dir = Math.sign(x - innerX) || 1;
    const bronze = share => css(mix(colors.gold, [38, 36, 54], share));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * size, size);
    ctx.rotate(Math.atan2(y - innerY, Math.abs(x - innerX)));

    ctx.beginPath();
    ctx.moveTo(-0.62, -0.08);
    ctx.quadraticCurveTo(-0.42, -0.2, -0.3, -0.42);
    ctx.quadraticCurveTo(-0.16, -0.66, -0.26, -0.86);
    ctx.quadraticCurveTo(-0.36, -1, -0.58, -0.94);
    ctx.quadraticCurveTo(-0.36, -1.26, -0.04, -1.04);
    ctx.quadraticCurveTo(0.26, -0.78, 0.14, -0.08);
    ctx.closePath();
    const wash = ctx.createLinearGradient(-0.4, -1, 0.1, 0);
    wash.addColorStop(0, bronze(0.32));
    wash.addColorStop(1, bronze(0.72));
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = bronze(0.2);
    ctx.stroke();
    ctx.strokeStyle = bronze(0.62);
    ctx.lineWidth = 0.045;
    [[-0.22, -0.4, 0.14, -0.36], [-0.17, -0.6, 0.15, -0.58], [-0.2, -0.82, 0.08, -0.84]].forEach(([x0, y0, x1, y1]) => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
    });

    // The foot wraps around the ridge, so the two read as one piece.
    ctx.fillStyle = css(mix(colors.ridge, colors.roofDark, 0.35));
    ctx.fillRect(-0.66, -0.14, 0.88, 0.36);
    ctx.fillStyle = css(mix(colors.ridge, colors.roofLight, 0.6));
    ctx.fillRect(-0.7, -0.18, 0.96, 0.08);
    ctx.restore();
}

// A bronze bell on a short chain, under the corner of a roof.
function paintBell(ctx, [x, y], size) {
    const bronze = "rgb(34, 36, 52)";
    strokeLine(ctx, [[x, y], [x, y + size * 1.5]], bronze, size * 0.14);
    [0.5, 1].forEach(at => strokeLine(ctx, [[x - size * 0.2, y + size * at], [x + size * 0.2, y + size * at]], bronze, size * 0.16));
    ctx.beginPath();
    ctx.moveTo(x - size * 0.2, y + size * 1.4);
    ctx.quadraticCurveTo(x - size * 0.5, y + size * 1.6, x - size * 0.48, y + size * 2.3);
    ctx.lineTo(x - size * 0.72, y + size * 2.66);
    ctx.lineTo(x + size * 0.72, y + size * 2.66);
    ctx.lineTo(x + size * 0.48, y + size * 2.3);
    ctx.quadraticCurveTo(x + size * 0.5, y + size * 1.6, x + size * 0.2, y + size * 1.4);
    ctx.closePath();
    ctx.fillStyle = bronze;
    ctx.fill();
    strokeLine(ctx, [[x - size * 0.28, y + size * 1.7], [x - size * 0.34, y + size * 2.4]], "rgb(112, 122, 160)", size * 0.12);
    strokeLine(ctx, [[x, y + size * 2.66], [x, y + size * 3.2]], bronze, size * 0.2);
}

// Woodwork of a big gable: pale plaster behind red beams, wide boards along its edges and gilded
// fittings. at(t, share) gives a point of the triangle: t from its foot (0) to its tip (1), share
// from one edge (-1) to the other (1).
function paintGableFrame(ctx, at, scale, colors) {
    const steps = Array.from({ length: 9 }, (_, i) => i / 8);
    const red = css(mix(colors.column, [60, 14, 26], 0.25));
    const shade = css(mix(colors.column, [16, 8, 24], 0.72));
    fillShape(ctx, [...steps.map(t => at(t * 0.9, -0.84)), ...steps.slice().reverse().map(t => at(t * 0.9, 0.84))],
        css(mix(colors.stone, [34, 28, 58], 0.45)));
    const beam = (from, to, width) => {
        strokeLine(ctx, [[from[0], from[1] + width * 0.4], [to[0], to[1] + width * 0.4]], shade, width);
        strokeLine(ctx, [from, to], red, width * 0.8);
    };
    [-0.66, -0.34, 0.34, 0.66].forEach(share => beam(at(0.02, share), at(0.3, share * 1.25), 3.4 * scale));
    beam(at(0.3, 0), at(0.85, 0), 5 * scale);
    [-0.45, 0.45].forEach(share => beam(at(0.34, share), at(0.56, share), 3.4 * scale));
    beam(at(0.03, -0.9), at(0.03, 0.9), 7 * scale);
    beam(at(0.32, -0.9), at(0.32, 0.9), 7 * scale);
    beam(at(0.58, -0.84), at(0.58, 0.84), 5 * scale);
    // Carved brackets on the beams.
    [[0.32, -0.45], [0.32, 0.45], [0.58, 0]].forEach(([t, share]) => {
        const [x, y] = at(t, share);
        paintOrnament(ctx, x, y - 2 * scale, 3.6 * scale, mix(colors.gold, colors.column, 0.35));
    });
    [-1, 1].forEach(edge => {
        const board = steps.map(t => at(t, edge * 0.9));
        strokeLine(ctx, board.map(([x, y]) => [x, y + 3 * scale]), shade, 13 * scale);
        strokeLine(ctx, board, css(colors.column), 10 * scale);
        [0.12, 0.42, 0.7].forEach(t => {
            const [x, y] = at(t, edge * 0.9);
            ctx.fillStyle = css(colors.gold);
            ctx.beginPath();
            ctx.arc(x, y, 2.5 * scale, 0, Math.PI * 2);
            ctx.fill();
        });
    });
    // The pendant that hangs from the tip.
    const [x, y] = at(0.93, 0);
    paintOrnament(ctx, x, y + 9 * scale, 8 * scale, mix(colors.gold, colors.column, 0.3));
    paintOrnament(ctx, x, y + 5 * scale, 4.5 * scale, colors.gold);
}

// A curved gable set into the edge of a roof, above the big windows: it rises in the middle and
// runs out flat to both sides. "at" is its middle along the front, "half" half its width.
function paintArchedGable(painter, project, { at, half, rise, a, b, b2, bottom, height, curve, colors, tile, tint }) {
    const { ctx } = painter;
    const { scale } = project;
    const shares = Array.from({ length: 33 }, (_, i) => i / 16 - 1);
    const getRise = share => rise * ((1 + Math.cos(Math.PI * share)) / 2) ** 0.8;
    const edge = shares.map(share => project(at + share * half, bottom + getRise(share), b + 5));
    // Where its roof runs into the slope behind it.
    const seam = shares.map(share => {
        const up = getRise(share) + 5;
        return project(at + share * half * 0.96, bottom + up, lerp(b, b2, (up / height) ** (1 / curve)));
    });
    const lower = by => edge.map(([x, y]) => [x, y + by * scale]);
    const face = [...edge, project(at + half, bottom - 13, b + 5), project(at - half, bottom - 13, b + 5)];
    fillShape(ctx, face, css(mix(colors.column, [22, 8, 20], 0.6)));

    fillShape(ctx, [...edge, ...seam.slice().reverse()], css(tint(0.42)));
    const lines = Math.round(half * 2 / tile);
    for (let i = 0; i <= lines; i++) {
        const index = Math.min(shares.length - 1, Math.round(i / lines * (shares.length - 1)));
        strokeLine(ctx, [edge[index], seam[index]], css(tint(0.05)), tile * scale * 0.4);
        strokeLine(ctx, [[edge[index][0] - 3 * scale, edge[index][1]], [seam[index][0] - 3 * scale, seam[index][1]]], css(tint(0.75)), tile * scale * 0.18);
    }
    strokeLine(ctx, seam, css(tint(0.62)), 3 * scale);
    // Red board under its edge, with gold studs, then the thick rolled edge itself.
    strokeLine(ctx, lower(17), css(mix(colors.column, [20, 8, 20], 0.55)), 9 * scale);
    strokeLine(ctx, lower(13), css(mix(colors.column, [196, 66, 56], 0.3)), 9 * scale);
    [4, 8, 12, 20, 24, 28].forEach(i => {
        const [x, y] = edge[i];
        ctx.fillStyle = css(colors.gold);
        ctx.beginPath();
        ctx.arc(x, y + 13 * scale, 2.9 * scale, 0, Math.PI * 2);
        ctx.fill();
    });
    strokeLine(ctx, lower(3), css(mix(colors.roofDark, [0, 0, 0], 0.4)), 13 * scale);
    strokeLine(ctx, edge, css(mix(colors.ridge, colors.roofDark, 0.2)), 10 * scale);
    strokeLine(ctx, lower(-3.5), css(mix(colors.ridge, colors.roofLight, 0.75)), 2 * scale);
    // Gilded carving in the middle, and a crest on top.
    const [x, y] = edge[16];
    ctx.fillStyle = css(mix(colors.gold, colors.column, 0.15));
    ctx.beginPath();
    ctx.moveTo(x - 24 * scale, y + 13 * scale);
    ctx.quadraticCurveTo(x - 10 * scale, y + 11 * scale, x, y + 13 * scale);
    ctx.quadraticCurveTo(x + 10 * scale, y + 11 * scale, x + 24 * scale, y + 14 * scale);
    ctx.quadraticCurveTo(x + 11 * scale, y + 19 * scale, x, y + 30 * scale);
    ctx.quadraticCurveTo(x - 11 * scale, y + 19 * scale, x - 24 * scale, y + 13 * scale);
    ctx.fill();
    [[-10, 5], [10, 5], [0, 9]].forEach(([dx, size]) => {
        ctx.fillStyle = css(mix(colors.ridge, colors.roofLight, dx < 0 ? 0.5 : 0.2));
        ctx.beginPath();
        ctx.ellipse(x + dx * scale, y - (8 + size * 0.5) * scale, 7 * scale, size * scale, 0, 0, Math.PI * 2);
        ctx.fill();
    });
}

function paintOrnament(ctx, x, y, size, gold) {
    ctx.fillStyle = css(gold);
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.quadraticCurveTo(x + size * 1.4, y, x, y + size * 1.9);
    ctx.quadraticCurveTo(x - size * 1.4, y, x, y - size);
    ctx.fill();
}

// ===== WALLS =====
// One side of a storey, from corner to corner: windows between columns, beams, and the
// shadow of the roof above it.
function paintWall(painter, project, from, to, bottom, top, { colors, bay, lit, shade, detail, bright, windows }) {
    const { ctx, glow, random } = painter;
    const at = (share, y) => project(lerp(from[0], to[0], share), y, lerp(from[1], to[1], share));
    const panel = (s0, s1, y0, y1) => [at(s0, y0), at(s1, y0), at(s1, y1), at(s0, y1)];
    const height = top - bottom;
    const sill = bottom + height * windows[0];
    const lintel = bottom + height * windows[1];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const bays = Math.max(1, Math.round(length / bay));
    const { scale } = project;

    coverLights(painter, panel(0, 1, bottom, top));
    fillShape(ctx, panel(0, 1, bottom, top), css(mix(mix(colors.wall, [0, 0, 0], 0.4), colors.wall, shade * 1.4)));
    for (let i = 0; i < bays; i++) {
        const s0 = (i + 0.14) / bays;
        const s1 = (i + 0.86) / bays;
        const window = panel(s0, s1, sill, lintel);
        if (random() >= lit) {
            fillShape(ctx, window, css(mix(colors.windowOff, colors.stone, shade * 0.4)));
            continue;
        }
        const strength = random.range(0.62, 1) * bright;
        const light = ctx.createLinearGradient(0, window[2][1], 0, window[0][1]);
        light.addColorStop(0, css(mix([190, 104, 42], colors.window, strength * 0.7)));
        light.addColorStop(1, css(mix([220, 140, 60], [255, 236, 170], strength)));
        fillShape(ctx, window, light);
        fillShape(glow, window, css(colors.window, 0.5 * strength));
        const [x, y] = at((s0 + s1) / 2, (sill + lintel) / 2);
        paintLight(painter, x, y, bay * scale * 2.1, [255, 160, 70], 0.2 * strength);
        if (!detail) continue;
        // Paper windows: a wooden grid in front of the light.
        const wood = css(mix(colors.column, [40, 14, 14], 0.5), 0.85);
        for (let bar = 0; bar <= 4; bar++) {
            const s = lerp(s0, s1, bar / 4);
            strokeLine(ctx, [at(s, sill), at(s, lintel)], wood, (bar % 4 ? 1.1 : 2.4) * scale);
        }
        for (let bar = 0; bar <= 3; bar++) {
            const y = lerp(sill, lintel, bar / 3);
            strokeLine(ctx, [at(s0, y), at(s1, y)], wood, (bar % 3 ? 1.1 : 2.4) * scale);
        }
    }

    const beam = css(mix(mix(colors.column, [0, 0, 0], 0.55), colors.column, shade * 1.25));
    const thick = (detail ? 5 : 1.5) * scale;
    fillShape(ctx, panel(0, 1, lintel + height * 0.04, top), css(mix(colors.trim, [0, 0, 0], 0.25)));
    [bottom + height * 0.03, sill - height * 0.04, lintel + height * 0.04].forEach(y =>
        strokeLine(ctx, [at(0, y), at(1, y)], beam, thick));
    for (let i = 0; i <= bays; i++) {
        strokeLine(ctx, [at(i / bays, bottom), at(i / bays, top)], beam, thick * 1.25);
        if (!detail || i === bays) continue;
        // Brackets that carry the roof: arms that get wider towards it.
        for (const spot of [0, 0.5]) {
            const s = (i + spot) / bays;
            const arm = bay / length;
            [[0.05, 0.12], [0.095, 0.2], [0.14, 0.29]].forEach(([up, wide]) => {
                const y = lintel + height * up;
                const line = [at(Math.max(0, s - arm * wide), y), at(Math.min(1, s + arm * wide), y)];
                strokeLine(ctx, line.map(([px, py]) => [px, py + thick * 0.45]), "rgba(20, 8, 22, 0.8)", thick * 0.95);
                strokeLine(ctx, line, beam, thick * 0.85);
            });
            const [dotX, dotY] = at(s, lintel + height * 0.02);
            ctx.fillStyle = css(colors.gold, 0.85);
            ctx.fillRect(dotX - 1.6 * scale, dotY - 1.6 * scale, 3.2 * scale, 3.2 * scale);
        }
    }

    const [, shadowTop] = at(0.5, top);
    const [, shadowBottom] = at(0.5, detail ? lerp(bottom, lintel, 0.8) : lerp(bottom, top, 0.35));
    const shadow = ctx.createLinearGradient(0, shadowTop, 0, shadowBottom);
    shadow.addColorStop(0, "rgba(8, 8, 24, 0.72)");
    shadow.addColorStop(1, "rgba(8, 8, 24, 0)");
    fillShape(ctx, panel(0, 1, bottom, top), shadow);
}

// The front of a grand hall: pale panels set back between red posts, brackets under the beams,
// and one bay with three tall lit windows. "at" is its middle along the front, "half" half its width.
function paintGallery(painter, project, { halfX, halfZ, bottom, top, colors, bay, window }) {
    const { ctx, glow } = painter;
    const { scale } = project;
    const at = (px, share) => project(px, lerp(bottom, top, share), halfZ);
    const panel = (x0, x1, low, high) => [at(x0, low), at(x1, low), at(x1, high), at(x0, high)];
    const red = css(mix(colors.column, [60, 14, 26], 0.18));
    const shine = css(mix(colors.column, [214, 92, 84], 0.45));
    const dark = css(mix(colors.column, [14, 8, 24], 0.72));
    const beam = (x0, x1, share, width) => {
        const line = [at(x0, share), at(x1, share)];
        strokeLine(ctx, line.map(([x, y]) => [x, y + width * 0.45 * scale]), dark, width * scale);
        strokeLine(ctx, line, red, width * scale);
        strokeLine(ctx, line.map(([x, y]) => [x, y - width * 0.32 * scale]), shine, width * 0.16 * scale);
    };
    const post = (px, width) => {
        const line = [at(px, 0), at(px, 1)];
        strokeLine(ctx, line.map(([x, y]) => [x + width * 0.4 * scale, y]), dark, width * scale);
        strokeLine(ctx, line, red, width * scale);
        strokeLine(ctx, line.map(([x, y]) => [x - width * 0.3 * scale, y]), shine, width * 0.16 * scale);
    };

    const face = panel(-halfX, halfX, 0, 1);
    coverLights(painter, face);
    const plaster = ctx.createLinearGradient(0, at(-halfX, 1)[1], 0, at(-halfX, 0)[1]);
    plaster.addColorStop(0, css(mix(colors.stone, [24, 22, 52], 0.72)));
    plaster.addColorStop(0.45, css(mix(colors.stone, [48, 48, 92], 0.3)));
    plaster.addColorStop(1, css(mix(colors.stone, [40, 40, 84], 0.45)));
    fillShape(ctx, face, plaster);

    // Posts, except where the windows are.
    const [from, to] = [window.at - window.half, window.at + window.half];
    const posts = [];
    for (let px = from; px > -halfX + bay * 0.3; px -= bay) posts.push(px);
    for (let px = to; px < halfX - bay * 0.3; px += bay) posts.push(px);
    posts.push(-halfX, halfX);
    const sections = posts.filter(px => px !== from && px !== to);
    beam(-halfX, from, 0.36, 5);
    beam(to, halfX, 0.36, 5);
    sections.forEach(px => post(px, 8));
    // Brackets: arms that get wider towards the beam, on every post and halfway between them.
    [...sections, ...sections.map(px => px + bay / 2)].filter(px => px < from - 12 || px > to + 12).forEach((px, i) => {
        if (px > halfX) return;
        const onPost = i < sections.length;
        [[0.6, 9], [0.66, 15], [0.72, 22]].slice(onPost ? 0 : 1).forEach(([share, half]) => {
            strokeLine(ctx, [at(px - half, share - 0.012), at(px + half, share - 0.012)], dark, 5 * scale);
            strokeLine(ctx, [at(px - half, share), at(px + half, share)], red, 4 * scale);
        });
        if (!onPost) strokeLine(ctx, [at(px, 0.6), at(px, 0.72)], red, 5 * scale);
    });

    // The window bay: three windows with paper panes in a wooden grid.
    fillShape(ctx, panel(from, to, 0.02, 0.98), css(mix(colors.column, [26, 8, 20], 0.6)));
    const width = (to - from) / 3;
    for (let i = 0; i < 3; i++) {
        const x0 = from + width * (i + 0.17);
        const x1 = from + width * (i + 0.83);
        const pane = panel(x0, x1, 0.31, 0.8);
        const light = ctx.createLinearGradient(0, pane[2][1], 0, pane[0][1]);
        light.addColorStop(0, "rgb(244, 176, 84)");
        light.addColorStop(0.45, "rgb(255, 226, 140)");
        light.addColorStop(1, "rgb(255, 200, 104)");
        fillShape(ctx, pane, light);
        fillShape(glow, pane, css(colors.window, 0.5));
        const [x, y] = at((x0 + x1) / 2, 0.55);
        paintLight(painter, x, y, width * scale * 1.9, [255, 160, 70], 0.24);
        const wood = "rgba(132, 66, 38, 0.8)";
        [1, 2, 3].forEach(bar => strokeLine(ctx, [at(lerp(x0, x1, bar / 4), 0.31), at(lerp(x0, x1, bar / 4), 0.8)], wood, 1.1 * scale));
        [1, 2, 3, 4, 5].forEach(bar => strokeLine(ctx, [at(x0, lerp(0.31, 0.8, bar / 6)), at(x1, lerp(0.31, 0.8, bar / 6))], wood, 1.1 * scale));
        strokeLine(ctx, [...pane, pane[0]], css(mix(colors.column, [30, 10, 16], 0.3)), 3.6 * scale);
    }
    beam(from, to, 0.24, 6);
    beam(from, to, 0.86, 6);
    post(from, 13);
    post(to, 13);

    // Shade under the eaves, then the long beams in front of it all.
    const shade = ctx.createLinearGradient(0, at(-halfX, 1)[1], 0, at(-halfX, 0.55)[1]);
    shade.addColorStop(0, "rgba(10, 8, 26, 0.6)");
    shade.addColorStop(1, "rgba(10, 8, 26, 0)");
    fillShape(ctx, panel(-halfX, halfX, 0.55, 1), shade);
    beam(-halfX, from, 0.78, 8);
    beam(to, halfX, 0.78, 8);
    beam(-halfX, halfX, 0.95, 8);
    beam(-halfX - 8, halfX + 8, 0, 11);
    posts.forEach(px => {
        const [x, y] = at(px, 0);
        ctx.fillStyle = css(colors.gold);
        ctx.beginPath();
        ctx.arc(x, y, 3.4 * scale, 0, Math.PI * 2);
        ctx.fill();
    });
}

function paintBalcony(painter, project, halfX, halfZ, bottom, height, { colors, bay, detail }) {
    const { ctx } = painter;
    const { side, scale } = project;
    const color = css(mix(colors.column, colors.stone, 0.12));
    const paintSide = (from, to) => {
        const at = (share, y) => project(lerp(from[0], to[0], share), y, lerp(from[1], to[1], share));
        [0.12, 0.6, 1].forEach(share => strokeLine(ctx,
            [at(0, bottom + height * share), at(1, bottom + height * share)], color, (detail ? 3.4 : 1) * scale));
        const posts = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / bay * 1.5));
        for (let i = 0; i <= posts; i++) {
            strokeLine(ctx, [at(i / posts, bottom), at(i / posts, bottom + height * 1.15)], color, (detail ? 4 : 1.1) * scale);
        }
    };
    paintSide([side * halfX, -halfZ], [side * halfX, halfZ]);
    paintSide([-halfX, halfZ], [halfX, halfZ]);
}

// A stone platform with steps running all the way round it, each one smaller than the one below.
function paintPlinth(painter, project, { halfX, halfZ, steps, rise, tread, colors }) {
    const { ctx } = painter;
    const { side, scale } = project;
    const SLAB = 46;                            // length of the paving slabs
    const tone = (light, dark) => css(mix(mix(colors.stone, [150, 164, 214], light), [18, 20, 46], dark));
    for (let step = 0; step < steps; step++) {
        const out = (steps - 1 - step) * tread + 12;
        const [x, z] = [halfX + out, halfZ + out];
        const [low, high] = [step * rise, (step + 1) * rise];
        const ring = level => [project(side * x, level, -z), project(side * x, level, z), project(-side * x, level, z)];
        const [back, near, far] = ring(high);
        const [backLow, nearLow, farLow] = ring(low);
        fillShape(ctx, [back, near, nearLow, backLow], tone(0, 0.42));
        fillShape(ctx, [near, far, farLow, nearLow], tone(0, 0.62));
        strokeLine(ctx, [backLow, nearLow, farLow], "rgba(14, 16, 42, 0.6)", 2.2 * scale);
        fillShape(ctx, [back, near, far, project(-side * x, high, -z)], tone(0.12, 0.12));
        // Joints between the slabs, on the tread and down its front.
        const joint = (px, pz, inX, inZ) => strokeLine(ctx,
            [project(px, low, pz), project(px, high, pz), project(px - inX, high, pz - inZ)], "rgba(36, 42, 82, 0.55)", 1.1 * scale);
        const shift = step % 2 * SLAB / 2;
        for (let pz = -z + SLAB - shift; pz < z; pz += SLAB) joint(side * x, pz, side * tread, 0);
        for (let px = -x + SLAB - shift; px < x; px += SLAB) joint(px, z, 0, tread);
        strokeLine(ctx, [back, near, far], tone(0.9, 0), 1.7 * scale);
    }
    return steps * rise;
}

// An open lower floor: a dark wall set back behind red pillars, which carry the floor of the storey
// above. That floor sticks out all round, as a balcony.
function paintUndercroft(painter, project, { halfX, halfZ, bottom, top, inset, out, wall }) {
    const { ctx } = painter;
    const { side, scale } = project;
    const { colors } = wall;
    const [innerX, innerZ] = [halfX - inset, halfZ - inset];
    // The floor in the shade of the storey above.
    fillShape(ctx, [[side, -1], [side, 1], [-side, 1], [-side, -1]].map(([x, z]) => project(x * halfX, bottom, z * halfZ)), "rgba(10, 12, 38, 0.5)");
    const dim = { ...wall, lit: 0, windows: [0.3, 0.8], detail: false, colors: { ...colors, wall: [40, 26, 42], windowOff: [58, 60, 92] } };
    paintWall(painter, project, [side * innerX, -innerZ], [side * innerX, innerZ], bottom, top, { ...dim, shade: 0.42 });
    paintWall(painter, project, [-innerX, innerZ], [innerX, innerZ], bottom, top, { ...dim, shade: 0.24 });

    // The way in: an open double door in the middle of the end wall, with light behind it.
    const DOOR = 25;
    const at = (pz, share, shiftX = 0) => project(side * (innerX + shiftX), lerp(bottom, top, share), pz);
    const opening = [at(-DOOR, 0), at(DOOR, 0), at(DOOR, 0.8), at(-DOOR, 0.8)];
    const light = ctx.createLinearGradient(0, opening[3][1], 0, opening[1][1]);
    light.addColorStop(0, "rgb(168, 88, 44)");
    light.addColorStop(1, "rgb(255, 214, 134)");
    fillShape(ctx, opening, light);
    fillShape(painter.glow, opening, css(colors.window, 0.3));
    [-1, 1].forEach(leaf => fillShape(ctx, [at(leaf * DOOR, 0), at(leaf * DOOR, 0.8), at(leaf * DOOR * 0.94, 0.82, 17), at(leaf * DOOR * 0.94, -0.02, 17)],
        css(mix(colors.column, [22, 8, 20], leaf < 0 ? 0.35 : 0.6))));
    strokeLine(ctx, [at(-DOOR, 0), at(-DOOR, 0.8), at(DOOR, 0.8), at(DOOR, 0)], css(mix(colors.column, [40, 12, 24], 0.2)), 4 * scale);
    const spill = [at(-DOOR, 0), at(DOOR, 0), at(DOOR * 1.7, 0, inset + 26), at(-DOOR * 1.7, 0, inset + 26)];
    const onFloor = ctx.createLinearGradient(...at(0, 0), ...at(0, 0, inset + 26));
    onFloor.addColorStop(0, "rgba(255, 196, 112, 0.5)");
    onFloor.addColorStop(1, "rgba(255, 190, 104, 0)");
    fillShape(ctx, spill, onFloor);
    paintLight(painter, ...at(0, 0.2), 62 * scale, [255, 176, 84], 0.4);

    const pillar = (px, pz) => {
        const [foot, head] = [project(px, bottom, pz), project(px, top, pz)];
        const width = 12 * scale;
        coverLights(painter, [[foot[0] - width / 2, foot[1]], [foot[0] + width * 0.7, foot[1]], [head[0] + width * 0.7, head[1]], [head[0] - width / 2, head[1]]]);
        strokeLine(ctx, [[foot[0] + width * 0.3, foot[1]], [head[0] + width * 0.3, head[1]]], css(mix(colors.column, [18, 8, 24], 0.65)), width);
        strokeLine(ctx, [foot, head], css(mix(colors.column, [50, 14, 28], 0.25)), width * 0.85);
        strokeLine(ctx, [[foot[0] - width * 0.24, foot[1]], [head[0] - width * 0.24, head[1]]], css(mix(colors.column, [206, 110, 110], 0.4)), width * 0.16);
        strokeLine(ctx, [[foot[0] - width * 0.5, foot[1] + 1], [foot[0] + width * 0.6, foot[1] + 1]], css(mix(colors.stone, [70, 78, 120], 0.4)), width * 0.6);
    };
    const count = Math.max(1, Math.round(halfZ * 2 / (wall.bay * 2.2)));
    for (let i = 0; i <= count; i++) pillar(side * halfX, lerp(-halfZ, halfZ, i / count));
    const along = Math.max(1, Math.round(halfX * 2 / (wall.bay * 2.2)));
    for (let i = 1; i <= along; i++) pillar(lerp(side * halfX, -side * halfX, i / along), halfZ);

    // The floor above, with its shadow on what is below it.
    const [edgeX, edgeZ] = [halfX + out, halfZ + out];
    const rim = [project(side * edgeX, top, -edgeZ), project(side * edgeX, top, edgeZ), project(-side * edgeX, top, edgeZ)];
    const down = (points, by) => points.map(([x, y]) => [x, y + by * scale]);
    const band = (from, to, color) => fillShape(ctx, [...down(rim, from), ...down(rim, to).reverse()], color);
    [26, 20, 14].forEach(by => band(6, by, "rgba(8, 8, 26, 0.3)"));
    fillShape(ctx, [...rim, project(-side * edgeX, top, -edgeZ)], css([66, 60, 92]));
    coverLights(painter, [...rim, project(-side * edgeX, top, -edgeZ)]);
    coverLights(painter, [...rim, ...down(rim, 11).reverse()]);
    band(0, 11, css(mix(colors.column, [22, 10, 26], 0.62)));
    band(0, 4, css(mix(colors.column, [30, 10, 24], 0.2)));
    strokeLine(ctx, rim, css(mix(colors.gold, colors.column, 0.45)), 1.6 * scale);
    paintBell(ctx, down(rim, 11)[side < 0 ? 0 : 2], 10 * scale);
}

// A block of stone, wider at its foot.
function paintBlock(painter, project, halfX, halfZ, bottom, top, slope, colors) {
    const { ctx, random } = painter;
    const { side, scale } = project;
    const paintFace = (from, to, shade) => {
        const wide = 1 + slope;
        const corners = [
            project(from[0] * wide, bottom, from[1] * wide), project(to[0] * wide, bottom, to[1] * wide),
            project(to[0], top, to[1]), project(from[0], top, from[1])
        ];
        const wash = ctx.createLinearGradient(0, corners[2][1], 0, corners[0][1]);
        const color = mix(mix(colors.stone, [16, 18, 44], 0.78), colors.stone, shade);
        wash.addColorStop(0, css(color));
        wash.addColorStop(1, css(mix(color, [26, 32, 62], 0.55)));
        coverLights(painter, corners);
        fillShape(ctx, corners, wash);
        for (let i = 0; i < 9; i++) {           // streaks of damp
            const s = random();
            const x = lerp(corners[3][0], corners[2][0], s);
            const y = lerp(corners[3][1], corners[2][1], s);
            const length = (corners[0][1] - corners[3][1]) * random.range(0.2, 0.85);
            const wide = random.range(0.6, 2.6) * scale;
            fillShape(ctx, [[x - wide, y + 1], [x + wide, y + 1], [x + random.range(-1, 1), y + length]],
                css(random() < 0.6 ? [22, 26, 54] : [150, 160, 208], 0.16));
        }
        strokeLine(ctx, [corners[3], corners[2]], css(mix(color, [190, 205, 245], 0.45)), 1.6 * scale);
    };
    paintFace([side * halfX, -halfZ], [side * halfX, halfZ], project.shade(side, 0, 0));
    paintFace([-halfX, halfZ], [halfX, halfZ], project.shade(0, 0, 1));
}

// ===== WHOLE BUILDINGS =====
// x, y is the middle of its foot. Every storey is a bit smaller than the one below and has
// its own roof; the last roof is a "gable", a pointed "hip" or a "spire". A grand hall has a gallery
// instead of plain windows (where its lit bay is, per storey) and an arched gable over the top one.
// plinth: { steps, rise, tread } puts it on a stone platform with steps all round.
// undercroft: { height, inset } raises the whole house onto pillars, with a dark wall behind them.
// windows: how far up the wall they start and end; seen from above, the eaves hide the upper part,
// so there they have to end lower to leave the beams that carry the roof in view.
export function paintBuilding(painter, {
    x, y, scale = 1, yaw = 0.4, pitch = 0.2, horizon = null, distance = 900, width, depth, storeys = 1, storeyHeight = 20, shrink = 0.8,
    overhang = 9, roofHeight = 18, lift = 5, top = "gable", base = 0, slope = 0.12, balcony = false,
    bay = 12, tile = 4, lit = 0.5, bright = 1, finial = 0, detail = false,
    windows = [0.26, 0.74], gallery = null, arch = null, undercroft = null, plinth = null, colors = {}
}) {
    const project = createProjector({ x, y, scale, yaw, pitch: horizon === null ? pitch : 0, horizon, distance });
    const { side } = project;
    const palette = { ...PALETTE, ...colors };
    let halfX = width / 2;
    let halfZ = depth / 2;
    let level = 0;

    if (base) {
        paintBlock(painter, project, halfX * 1.06, halfZ * 1.06, 0, base, slope, palette);
        level = base;
    }
    if (plinth) level = paintPlinth(painter, project, { halfX, halfZ, ...plinth, colors: palette });
    if (undercroft) {
        paintUndercroft(painter, project, {
            halfX, halfZ, bottom: level, top: level + undercroft.height, inset: undercroft.inset, out: overhang * 0.35,
            wall: { colors: palette, bay, lit, bright, detail, windows }
        });
        level += undercroft.height;
    }
    for (let storey = 0; storey < storeys; storey++) {
        const isLast = storey === storeys - 1;
        const height = storeyHeight * (1 - storey * 0.06);
        const wall = { colors: palette, bay, lit, bright, detail, windows };
        paintWall(painter, project, [side * halfX, -halfZ], [side * halfX, halfZ], level, level + height,
            { ...wall, shade: project.shade(side, 0, 0) });
        if (gallery) {
            paintGallery(painter, project, {
                halfX, halfZ, bottom: level, top: level + height, colors: palette, bay, window: gallery[storey]
            });
        } else {
            paintWall(painter, project, [-halfX, halfZ], [halfX, halfZ], level, level + height,
                { ...wall, shade: project.shade(0, 0, 1) });
        }
        if (balcony) {
            paintBalcony(painter, project, halfX + overhang * 0.35, halfZ + overhang * 0.35, level, height * 0.24, wall);
        }
        level += height;

        const roof = {
            a: halfX + overhang, b: halfZ + overhang, bottom: level - overhang * 0.2, lift,
            colors: palette, tile, detail, wall: { halfX, halfZ, top: level }
        };
        if (!isLast) {
            halfX *= shrink;
            halfZ *= shrink;
            const height = roofHeight * 0.42;
            paintRoof(painter, project, { ...roof, a2: halfX + 1, b2: halfZ + 1, height });
            level += height * 0.8 - overhang * 0.2;
        } else if (top === "gable") {
            paintRoof(painter, project, {
                ...roof, a2: halfX * 0.86, b2: 0, height: roofHeight, gable: 0.42, finial, arch
            });
        } else {
            paintRoof(painter, project, {
                ...roof, a2: top === "hip" ? halfX * 0.5 : 0.6, b2: 0, height: roofHeight, finial: top === "hip" ? finial : 0
            });
            if (top === "spire") {
                const [tipX, tipY] = project(0, level + roofHeight, 0);
                strokeLine(painter.ctx, [[tipX, tipY + 2], [tipX, tipY - roofHeight * scale]], css(palette.ridge), 2.4 * scale);
                [0.25, 0.45, 0.65].forEach(share => strokeLine(painter.ctx, [
                    [tipX - 3 * scale * (1 - share * 0.7), tipY - roofHeight * scale * share],
                    [tipX + 3 * scale * (1 - share * 0.7), tipY - roofHeight * scale * share]
                ], css(palette.gold, 0.8), 1.4 * scale));
            }
        }
    }
}

// A stretch of fortress wall between two points of its top edge: smooth plaster under a dark
// coping. It can have buttresses (how many), and a raised band of stone this far below the top.
export function paintRampart(painter, { from, to, height, shade = 0.7, flare = 6, buttresses = 0, band = 0, colors = PALETTE }) {
    const { ctx, random, baseScale } = painter;
    const color = mix(mix(colors.stone, [16, 18, 44], 0.7), colors.stone, shade);
    const dark = mix(color, [24, 28, 58], 0.62);
    const light = mix(color, [176, 188, 232], 0.32);
    const top = share => [lerp(from[0], to[0], share), lerp(from[1], to[1], share)];
    const foot = share => {
        const [x, y] = top(share);
        return [x + lerp(-flare, flare, share), y + height];
    };
    const wash = ctx.createLinearGradient(0, Math.min(from[1], to[1]), 0, Math.max(from[1], to[1]) + height);
    wash.addColorStop(0, css(mix(color, light, 0.35)));
    wash.addColorStop(0.5, css(color));
    wash.addColorStop(1, css(mix(color, [30, 38, 70], 0.7)));
    const face = [top(0), top(1), foot(1), foot(0)];
    coverLights(painter, [[from[0], from[1] - 5], [to[0], to[1] - 5], foot(1), foot(0)]);       // its coping too
    fillShape(ctx, face, wash);

    const length = to[0] - from[0];
    ctx.save();
    ctx.beginPath();
    face.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.clip();
    for (let i = 0; i < length * height / 190; i++) {      // weathered plaster: big, faint, flat dabs
        const [x, y] = top(random());
        ctx.fillStyle = css(random() < 0.55 ? dark : light, random.range(0.04, 0.12));
        ctx.beginPath();
        ctx.ellipse(x, y + random() * height, random.range(4, 15), random.range(3, 11), random.range(-0.4, 0.4), 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < length / 13; i++) {                 // a little damp under the coping
        const [x, y] = top(random());
        const drop = random.range(0.1, 0.36) * height;
        fillShape(ctx, [[x - 1.6, y], [x + 1.6, y], [x + 0.3, y + drop]], css(dark, 0.22));
    }
    ctx.restore();

    for (let i = 0; i < buttresses; i++) {
        const share = buttresses === 1 ? 0.5 : lerp(0.05, 0.95, i / (buttresses - 1));
        const half = Math.min(4.6, length / buttresses / 5);
        const [x, y] = top(share);
        const [footX, footY] = foot(share);
        const strip = ctx.createLinearGradient(0, y, 0, footY);
        strip.addColorStop(0, css(light));
        strip.addColorStop(1, css(mix(light, [38, 46, 84], 0.65)));
        fillShape(ctx, [[x + half, y + 7], [x + half * 2.6, y + 7], [footX + half * 2.4, footY], [footX + half, footY]], css(dark, 0.55));
        fillShape(ctx, [[x - half, y + 5], [x + half, y + 5], [footX + half * 1.3, footY], [footX - half * 1.3, footY]], strip);
    }
    if (buttresses) {       // the beam they carry
        fillShape(ctx, [[from[0], from[1] + 1], [to[0], to[1] + 1], [to[0], to[1] + 8], [from[0], from[1] + 8]], css(light));
        strokeLine(ctx, [[from[0], from[1] + 9], [to[0], to[1] + 9]], css(dark, 0.7), 2);
    }

    if (band) {
        strokeLine(ctx, [[from[0], from[1] + band], [to[0], to[1] + band]], css(light), 2.6);
        strokeLine(ctx, [[from[0], from[1] + band + 2.4], [to[0], to[1] + band + 2.4]], css(dark, 0.6), 2);
    }

    // Coping along the top, with its shadow. Cut off straight at both ends.
    ctx.save();
    ctx.lineCap = "butt";
    const line = down => [[from[0], from[1] + down], [to[0], to[1] + down]];
    strokeLine(ctx, line(3), css(dark, 0.6), 3.4);
    strokeLine(ctx, line(0), css([48, 56, 92]), 4.6);
    strokeLine(ctx, line(-1.9), css([140, 156, 208]), Math.max(1, 1.2 / baseScale));
    ctx.restore();
}

// The castle's towers: a long, narrow block of masonry whose lit end sweeps out at the foot. On
// top, a red gallery runs back to a guard house. x, y is the middle of its foot.
export function paintGateTower(painter, {
    x, y, scale = 1, length = 56, width = 18, height = 48, flare = 13, lit = 0.35, colors = PALETTE
}) {
    const { ctx } = painter;
    const view = { yaw: 0.9, pitch: 0.34 };
    const project = createProjector({ x, y, scale, ...view });
    const halfX = length / 2;
    const halfZ = width / 2;
    const steps = Array.from({ length: 13 }, (_, i) => i / 12);     // from the top (0) to the foot (1)
    const sweep = (down, z) => project(-(halfX + flare * down ** 2.3), height * (1 - down), z * (1 + 0.14 * down));
    const bright = mix(colors.stone, [188, 200, 240], 0.5);
    const dim = mix(colors.stone, [28, 32, 66], 0.62);
    const fade = (color, share) => {
        const wash = ctx.createLinearGradient(0, project(0, height, 0)[1], 0, project(-halfX, 0, halfZ)[1]);
        wash.addColorStop(0, css(color));
        wash.addColorStop(1, css(mix(color, [34, 42, 78], share)));
        return wash;
    };
    const cover = (points, fill) => {
        coverLights(painter, points);
        fillShape(ctx, points, fill);
    };

    // The long side, in the shade, with a pilaster at its far end; then the end that faces the moon.
    const near = steps.map(down => sweep(down, halfZ));
    cover([...near, project(halfX, 0, halfZ), project(halfX, height, halfZ)], fade(dim, 0.45));
    const pilaster = (from, to, color) => fillShape(ctx, [
        project(from, height - 3, halfZ), project(to, height - 3, halfZ), project(to, 0, halfZ), project(from, 0, halfZ)
    ], fade(color, 0.6));
    pilaster(halfX - 11, halfX, mix(bright, dim, 0.35));
    pilaster(-4, 2, mix(bright, dim, 0.78));
    cover([...steps.map(down => sweep(down, -halfZ)), ...near.slice().reverse()], fade(bright, 0.4));
    strokeLine(ctx, near, css(mix(bright, [226, 234, 255], 0.5)), 0.9 * scale);

    // A footing of heavier stones, a little wider than the tower, with the shade where it meets the ground.
    const FOOT = 5.5;
    const [footX, footZ] = [halfX + flare + 3, halfZ * 1.14 + 3];
    const foot = up => [project(-footX, up, -footZ), project(-footX, up, footZ), project(halfX - 5, up, footZ)];
    const [low, high] = [foot(0), foot(FOOT)];
    strokeLine(ctx, low, "rgba(14, 18, 44, 0.55)", 4 * scale);
    fillShape(ctx, [high[0], high[1], low[1], low[0]], css(mix(bright, dim, 0.3)));
    fillShape(ctx, [high[1], high[2], low[2], low[1]], css(mix(dim, [18, 22, 50], 0.25)));
    strokeLine(ctx, high, css(mix(bright, [214, 224, 255], 0.4)), 1.1 * scale);
    [0.35, 0.7].forEach(share => strokeLine(ctx, [low, high].map(([a, b]) => [lerp(a[0], b[0], share), lerp(a[1], b[1], share)]),
        "rgba(40, 46, 88, 0.6)", 0.8 * scale));
    [0.2, 0.4, 0.6, 0.8].forEach(share => strokeLine(ctx, [low, high].map(([, b, c]) => [lerp(b[0], c[0], share), lerp(b[1], c[1], share)]),
        "rgba(14, 18, 46, 0.6)", 0.8 * scale));

    // Two slabs on top, under the gallery.
    [[height - 9, height - 5, 1], [height - 4, height + 1, 3]].forEach(([low, high, out]) => {
        const corner = (px, pz, py) => project(px, py, pz);
        const [x0, x1, z] = [-halfX - out, halfX + out * 0.3, halfZ + out];
        cover([corner(x0, z, high), corner(x1, z, high), corner(x1, z, low), corner(x0, z, low)], css(mix(dim, bright, 0.22)));
        cover([corner(x0, -z, high), corner(x0, z, high), corner(x0, z, low), corner(x0, -z, low)], css(bright));
    });
    // The same dark coping as on the walls runs around it.
    const rim = [project(-halfX - 3, height + 1, -halfZ - 3), project(-halfX - 3, height + 1, halfZ + 3), project(halfX + 1, height + 1, halfZ + 3)];
    strokeLine(ctx, rim, css([48, 56, 92]), 2.6 * scale);
    strokeLine(ctx, rim.map(([px, py]) => [px, py - 1.2 * scale]), css([140, 156, 208]), 0.8 * scale);

    const house = {
        scale, colors, lit, tile: 3.6, bay: 8, lift: 4, storeyHeight: 15, roofHeight: 15, overhang: 6
    };
    const [backX, backY] = project(halfX * 0.62, height, 0);
    paintBuilding(painter, { ...house, x: backX, y: backY, yaw: 0.36, pitch: 0.3, width: 32, depth: 18, storeyHeight: 20 });
    const [frontX, frontY] = project(-halfX * 0.22, height, 0);
    paintBuilding(painter, { ...house, ...view, x: frontX, y: frontY, width: length * 0.8, depth: width + 1 });
}

// A free-standing Japanese gate: two round posts leaning in a little, two beams, a plaque between
// them, a sacred rope with paper streamers, and a small tiled roof. x, y is the middle of its foot.
export function paintTorii(painter, { x, y, width, height, tilt = 0, colors = PALETTE }) {
    const { ctx } = painter;
    const red = mix(colors.column, [208, 72, 60], 0.45);
    const dark = mix(red, [26, 8, 26], 0.6);
    const shine = mix(red, [255, 176, 150], 0.5);
    const at = (px, up) => [x + px, y + px * tilt - up];
    const half = width / 2;

    [-1, 1].forEach(side => {
        const [foot, head] = [at(side * half, 0), at(side * half * 0.92, height)];
        const post = (offset, wide, color) => fillShape(ctx, [
            [foot[0] + offset - wide, foot[1]], [foot[0] + offset + wide, foot[1]],
            [head[0] + offset * 0.85 + wide * 0.85, head[1]], [head[0] + offset * 0.85 - wide * 0.85, head[1]]
        ], color);
        // The ring of stone it stands in, with its shadow.
        ctx.fillStyle = "rgba(14, 18, 46, 0.45)";
        ctx.beginPath();
        ctx.ellipse(foot[0] + 1.6, foot[1] + 1.6, 5, 1.9, 0, 0, Math.PI * 2);
        ctx.fill();
        post(0, 2.1, css(red));
        post(1.15, 0.95, css(dark));
        post(-1.1, 0.32, css(shine));
        fillShape(ctx, [[foot[0] - 2.4, foot[1] - 5.2], [foot[0] + 2.4, foot[1] - 5.2], [foot[0] + 2.4, foot[1]], [foot[0] - 2.4, foot[1]]], css([32, 32, 58]));
        fillShape(ctx, [[foot[0] - 3.5, foot[1] + 1.4], [foot[0] + 3.5, foot[1] + 1.4], [foot[0] + 2.9, foot[1] - 1.8], [foot[0] - 2.9, foot[1] - 1.8]],
            css(mix(colors.stone, [150, 162, 208], 0.4)));
    });

    const beam = (reach, up, thick, curl = 0) => {
        const line = Array.from({ length: 13 }, (_, i) => i / 6 - 1).map(share => at(share * reach, up + curl * share * share));
        const below = line.map(([px, py]) => [px, py + thick]);
        fillShape(ctx, [...line, ...below.slice().reverse()], css(red));
        fillShape(ctx, [...line.map(([px, py]) => [px, py + thick * 0.62]), ...below.slice().reverse()], css(dark));
        strokeLine(ctx, line.map(([px, py]) => [px, py + 0.35]), css(shine), 0.5);
    };
    beam(half + 5, height * 0.76, 3);
    [-1, 1].forEach(side => {               // the wedges that hold it
        const [px, py] = at(side * (half * 0.94 + 3.4), height * 0.76 + 0.9);
        fillShape(ctx, [[px - 0.9, py], [px + 0.9, py], [px + 0.9, py + 4.6], [px - 0.9, py + 4.6]], css(dark));
    });
    beam(half + 7, height * 0.98, 4, 1.4);

    // Plaque, framed in gold.
    const [plaqueX, plaqueY] = at(0, height * 0.99);
    const board = (inset, color) => fillShape(ctx, [
        [plaqueX - 3.4 + inset, plaqueY + inset], [plaqueX + 3.4 - inset, plaqueY + inset],
        [plaqueX + 3 - inset, plaqueY + 9.4 - inset], [plaqueX - 3 + inset, plaqueY + 9.4 - inset]
    ], color);
    board(0, css(colors.gold));
    board(0.8, css([34, 30, 62]));
    [2.4, 4.6, 6.8].forEach(down => strokeLine(ctx, [[plaqueX - 1.1, plaqueY + down], [plaqueX + 1.1, plaqueY + down]], css(colors.gold, 0.85), 0.6));

    // The rope sags between the posts, and streamers hang from it.
    const rope = Array.from({ length: 17 }, (_, i) => i / 8 - 1).map(share => at(share * half * 0.88, height * 0.68 - 3.4 * (1 - share * share)));
    strokeLine(ctx, rope.map(([px, py]) => [px, py + 0.5]), css([88, 74, 74]), 1.7);
    strokeLine(ctx, rope, css([206, 186, 146]), 1.15);
    [4, 8, 12].forEach(i => {
        const [px, py] = rope[i];
        fillShape(ctx, [[px - 0.7, py], [px + 0.7, py], [px + 1.3, py + 2], [px + 0.3, py + 2.2], [px + 1.4, py + 4.2], [px + 0.2, py + 4.4],
            [px + 0.9, py + 6], [px - 0.9, py + 4.2], [px - 0.1, py + 4], [px - 1, py + 2.1], [px, py + 1.9]], css([226, 230, 248]));
    });

    // The roof, on short struts.
    [-0.62, 0, 0.62].forEach(share => strokeLine(ctx, [at(share * half, height * 0.98), at(share * half, height + 3)], css(dark), 2));
    const [roofX, roofY] = at(0, height + 1.5);
    paintBuilding(painter, {
        x: roofX, y: roofY, width: width + 9, depth: 9, storeyHeight: 2.4, roofHeight: 11, overhang: 6, lift: 4.6, lit: 0, yaw: -0.24, pitch: 0.3,
        tile: 3.6, bay: 9, finial: 5, colors
    });
}

// The way in: a closed double door under a small roof whose gable faces the visitor. x, y is the
// middle of the threshold. frame: [left, right], how far its red beams reach to both sides, to tie it to what stands
// there. "tilt" turns it a little: how far level lines drop per unit to the right.
export function paintGatePorch(painter, { x, y, width = 30, height = 34, tilt = 0, frame = [x, x], colors = PALETTE }) {
    const { ctx, glow } = painter;
    [ctx, glow].forEach(canvas => {
        canvas.save();
        canvas.transform(1, tilt, 0, 1, 0, -x * tilt);
    });
    const half = width / 2;
    const top = y - height;
    const post = half + 3;
    const red = mix(colors.column, [190, 66, 66], 0.25);
    const dark = mix(red, [22, 8, 24], 0.62);
    const shine = mix(red, [236, 150, 132], 0.5);
    const beam = (x0, x1, level, thick) => {
        fillShape(ctx, [[x0, level], [x1, level], [x1, level + thick], [x0, level + thick]], css(red));
        fillShape(ctx, [[x0, level + thick * 0.68], [x1, level + thick * 0.68], [x1, level + thick], [x0, level + thick]], css(dark));
        strokeLine(ctx, [[x0 + 0.4, level + 0.4], [x1 - 0.4, level + 0.4]], css(shine), 0.6);
    };
    const pillar = (px, thick, from) => {
        fillShape(ctx, [[px - thick / 2, from], [px + thick / 2, from], [px + thick / 2, y + 2], [px - thick / 2, y + 2]], css(red));
        fillShape(ctx, [[px + thick * 0.14, from], [px + thick / 2, from], [px + thick / 2, y + 2], [px + thick * 0.14, y + 2]], css(dark));
        strokeLine(ctx, [[px - thick * 0.3, from + 1], [px - thick * 0.3, y]], css(shine), 0.6);
        const wide = thick * 0.78;          // its stone foot
        fillShape(ctx, [[px - wide, y + 3.8], [px + wide, y + 3.8], [px + wide * 0.86, y - 1.6], [px - wide * 0.86, y - 1.6]], css(mix(colors.stone, [44, 50, 92], 0.25)));
        strokeLine(ctx, [[px - wide * 0.8, y - 1.6], [px + wide * 0.8, y - 1.6]], css(mix(colors.stone, [196, 206, 242], 0.55)), 0.7);
    };

    // The doors: heavy planks with iron bands, rows of gilded studs, and a ring on each leaf.
    coverLights(painter, [[x - half, y + 1], [x - half, top], [x + half, top], [x + half, y + 1]]);
    const wood = mix(colors.column, [58, 20, 34], 0.5);
    const iron = mix(colors.gold, [36, 28, 48], 0.72);
    [-1, 1].forEach(side => {
        const at = (share, up) => [x + side * half * share, lerp(y + 0.6, top, up)];      // from the seam (0) to the hinges (1)
        fillShape(ctx, [at(0, 0), at(0, 1), at(1, 1), at(1, 0)], css(mix(wood, [18, 10, 28], side < 0 ? 0.05 : 0.24)));
        [0.2, 0.4, 0.6, 0.8].forEach(share => {
            strokeLine(ctx, [at(share, 0.01), at(share, 1)], css(mix(wood, [14, 8, 24], 0.62)), 0.7);
            strokeLine(ctx, [at(share + 0.03, 0.01), at(share + 0.03, 1)], css(mix(wood, [226, 140, 130], 0.24)), 0.35);
        });
        [0.1, 0.4, 0.66, 0.92].forEach(up => {
            fillShape(ctx, [at(0.04, up - 0.03), at(0.98, up - 0.03), at(0.98, up + 0.03), at(0.04, up + 0.03)], css(iron));
            strokeLine(ctx, [at(0.05, up + 0.028), at(0.97, up + 0.028)], css(mix(iron, [226, 206, 170], 0.4)), 0.35);
            [0.16, 0.38, 0.6, 0.82].forEach(share => {
                const [px, py] = at(share, up);
                ctx.fillStyle = css(colors.gold);
                ctx.beginPath();
                ctx.arc(px, py, 0.85, 0, Math.PI * 2);
                ctx.fill();
            });
        });
        // The ring, on a round plate.
        const [ringX, ringY] = at(0.2, 0.53);
        ctx.fillStyle = css(mix(colors.gold, [70, 48, 40], 0.3));
        ctx.beginPath();
        ctx.arc(ringX, ringY, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = css(colors.gold);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(ringX, ringY + 1.7, 1.5, 0, Math.PI * 2);
        ctx.stroke();
    });
    strokeLine(ctx, [[x, y], [x, top]], "rgb(20, 10, 26)", 1);           // the seam between them
    // Shade under the beam.
    const shade = ctx.createLinearGradient(0, top, 0, y - height * 0.45);
    shade.addColorStop(0, "rgba(12, 8, 28, 0.7)");
    shade.addColorStop(1, "rgba(12, 8, 28, 0)");
    fillShape(ctx, [[x - half, top], [x + half, top], [x + half, y - height * 0.45], [x - half, y - height * 0.45]], shade);
    // A worn stone threshold.
    fillShape(ctx, [[x - half, y - 0.6], [x + half, y - 0.6], [x + half + 1.5, y + 3], [x - half - 1.5, y + 3]], css(mix(colors.stone, [170, 182, 226], 0.35)));
    strokeLine(ctx, [[x - half - 1, y + 3], [x + half + 1, y + 3]], css(mix(colors.stone, [30, 34, 70], 0.7)), 1);

    // Its frame: beams that run on to both sides, then the pillars.
    const [left, right] = frame;
    [[left, x - post], [x + post, right]].filter(([x0, x1]) => x1 - x0 > 4).forEach(([x0, x1]) => {
        beam(x0, x1, y - 5, 4);
        beam(x0, x1, y - height * 0.46, 3);
        pillar(x0 === left ? left + 3 : right - 3, 5.4, top - 6);
    });
    beam(Math.min(left, x - post), Math.max(right, x + post), top - 7, 7);
    [-1, 1].forEach(side => pillar(x + side * post, 5.4, top - 1));
    for (let px = left + 8; px < right - 4; px += 11) {     // gold caps along the long beam
        ctx.fillStyle = css(colors.gold);
        ctx.beginPath();
        ctx.arc(px, top - 4.4, 1.1, 0, Math.PI * 2);
        ctx.fill();
    }

    // The gable and the two halves of its roof.
    const peak = top - 5 - height * 0.5;
    const eave = half + 12;
    const slope = side => [0, 0.25, 0.5, 0.75, 1].map(share => [
        x + side * eave * share, lerp(peak, top - 5, share ** 0.72) - (share === 1 ? 2.5 : 0)
    ]);
    fillShape(ctx, [...slope(-1).slice().reverse(), ...slope(1)], css(mix(colors.wall, colors.column, 0.5)));
    strokeLine(ctx, [[x - eave * 0.5, top - 10], [x + eave * 0.5, top - 10]], css(red), 1.8);
    strokeLine(ctx, [[x, peak + 3], [x, top - 8]], css(red), 1.8);
    paintOrnament(ctx, x, peak + 6, 1.8, colors.gold);
    [-1, 1].forEach(side => {
        const line = slope(side);
        coverLightsAlong(painter, line, 6.4);
        strokeLine(ctx, line, css(mix(colors.roofDark, [0, 0, 0], 0.3)), 6.4);
        strokeLine(ctx, line.map(([px, py]) => [px, py - 1]), css(mix(colors.roofDark, colors.roofLight, side < 0 ? 0.72 : 0.34)), 4);
        strokeLine(ctx, line.map(([px, py]) => [px, py - 2.8]), css(mix(colors.roofLight, [210, 222, 255], side < 0 ? 0.4 : 0)), 1);
    });
    [ctx, glow].forEach(canvas => canvas.restore());
}

// A red fence through a list of points, with a gold knob on every post.
export function paintFence(painter, { points, height, spacing, scale = 1, colors = PALETTE }) {
    const { ctx } = painter;
    const dark = css(mix(colors.column, [20, 8, 24], 0.5));
    const main = css(mix(colors.column, [170, 58, 62], 0.35));
    const shine = css([206, 120, 128], 0.75);
    for (let i = 0; i < points.length - 1; i++) {
        const [x0, y0, size0 = 1] = points[i];
        const [x1, y1, size1 = 1] = points[i + 1];
        const at = (share, up) => [lerp(x0, x1, share), lerp(y0, y1, share) - up * height * lerp(size0, size1, share)];
        [[0.12, 3], [0.46, 3], [0.8, 4]].forEach(([up, thick]) => {
            strokeLine(ctx, [at(0, up - 0.06), at(1, up - 0.06)], dark, thick * scale);
            strokeLine(ctx, [at(0, up), at(1, up)], main, thick * scale);
        });
        strokeLine(ctx, [at(0, 0.84), at(1, 0.84)], shine, 1.1 * scale);
        const posts = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / spacing));
        for (let post = 0; post <= posts; post++) {
            const share = post / posts;
            const [topX, topY] = at(share, 1.04);
            strokeLine(ctx, [at(share, -0.04), [topX, topY]], dark, 7 * scale);
            strokeLine(ctx, [at(share, -0.04), [topX, topY]], main, 5 * scale);
            paintOrnament(ctx, topX, topY - 3 * scale, 3.2 * scale, colors.gold);
        }
    }
}
