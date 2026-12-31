// ---------------------------------------------------------------------------
// Scenery - the fireworks behind the palace. Built like the ones of the homepage's New Year
// theme (assets/js/new_year.js), but for a night sky: it darkens a little during a show, and every
// explosion lights up the clouds and fog around it.
// Everything is measured in the scene's own units.
// ---------------------------------------------------------------------------
import { createCanvas } from "./paint.js";

const GROUND = 620;                             // rockets rise out of the fog down here
const FRONT_SHARE = 0.4;                        // how many go off in front of everything instead...
const FRONT_GROUND = 1120;                      // ...and come up from below the picture
// Where they burst. share: how many go there. front: the layer for the ones in front.
// None of them may cover the big buildings in the bottom right: the first area stays clear of them,
// and the second one, above them, is drawn behind them.
const AREAS = [
    { left: 330, right: 1240, top: 80, bottom: 330, share: 0.65, front: "front" },
    { left: 1640, right: 2110, top: 70, bottom: 190, share: 0.35, front: "behindBuildings" }
];
const FRONT_RIGHT_END = 1240;                   // rockets in front don't start further right than this
const ROCKET_TIME = { min: 1.1, max: 1.7 };     // seconds on the way up
const RADIUS = { min: 90, max: 185 };
const SPARKS = { min: 130, max: 200 };
const SPARK_LIFE = { min: 1.3, max: 2.3 };      // seconds
const WILLOW_SHARE = 0.24;                      // how many are golden, with long strands that hang in the air
const CHAIN_SHARE = 0.2;                        // how many set off smaller explosions around them:
const CHAIN_BURSTS = { min: 5, max: 9 };        // this many...
const CHAIN_WAIT = { min: 0.45, max: 1.35 };    // ...so many seconds after the big one...
const CHAIN_REACH = { min: 0.5, max: 0.95 };    // ...this far out, as a share of its radius
const SMALL = { radius: { min: 36, max: 62 }, sparks: { min: 34, max: 52 }, life: { min: 0.8, max: 1.4 }, flash: 0.35 };
const DRAG = 2.1;                               // higher = sparks stop sooner
const GRAVITY = 34;
const STREAK = 0.24;                            // seconds of flight drawn as a line behind each spark
const DIM = 0.38;                               // how dark the sky gets behind them
const DIM_SPEED = 2;
const FLASH_TIME = 0.9;
const FLASH_RADIUS = 560;                       // how far an explosion lights the scene
const SHOW_ROCKETS = 14;                        // in one show, when the button is pressed
const SHOW_WAIT = { min: 0.25, max: 1 };        // seconds between two of them
const CALM_WAIT = { min: 5, max: 11 };          // the same, while they only go off occasionally
const COLORS = [                                // [most sparks, the rest]
    [[255, 176, 48], [255, 226, 130]],
    [[255, 62, 58], [255, 190, 70]],
    [[64, 200, 255], [236, 244, 255]],
    [[214, 84, 255], [255, 120, 180]],
    [[64, 236, 140], [255, 226, 110]]
];

const random = (min, max) => min + Math.random() * (max - min);
const pickRandom = list => list[Math.floor(Math.random() * list.length)];

// Sparks that look nearly the same are drawn in one go, which is many times faster than one by one.
// Their brightness and thickness are rounded to these steps.
const ALPHA_STEP = 1 / 7;
const WIDTH_STEP = 0.4;

function groupSparks(sparks) {
    const groups = new Map();
    sparks.forEach(spark => {
        const left = 1 - spark.age / spark.life;
        const flicker = left < 0.45 ? 0.55 + 0.45 * Math.sin(spark.age * spark.twinkle) : 1;
        const alpha = Math.round(Math.min(1, left * 1.7) * flicker / ALPHA_STEP) * ALPHA_STEP;
        if (alpha <= 0) return;
        const width = Math.max(1, Math.round(spark.size * (0.5 + left * 0.6) / WIDTH_STEP)) * WIDTH_STEP;
        const key = `${spark.color}|${alpha}|${width}`;
        if (!groups.has(key)) groups.set(key, { color: spark.color, alpha, width, sparks: [] });
        groups.get(key).sparks.push(spark);
    });
    return groups;
}

// The light of an explosion, painted once per colour.
const FLASH_IMAGE = 256;                        // px
const flashImages = new Map();
function getFlashImage(color) {
    const key = String(color);
    if (!flashImages.has(key)) {
        const image = createCanvas(FLASH_IMAGE, FLASH_IMAGE);
        const ctx = image.getContext("2d");
        const half = FLASH_IMAGE / 2;
        const light = ctx.createRadialGradient(half, half, 0, half, half, half);
        light.addColorStop(0, `rgba(${color}, 0.42)`);
        light.addColorStop(0.25, `rgba(${color}, 0.17)`);
        light.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, FLASH_IMAGE, FLASH_IMAGE);
        flashImages.set(key, image);
    }
    return flashImages.get(key);
}

// canSee(area): whether any of it is on the screen.
export function createFireworks({ canSee = () => true } = {}) {
    let mode = "off";
    let rockets = [];
    let sparks = [];
    let flashes = [];
    let planned = [];                   // small explosions still to come
    let toLaunch = 0;
    let nextIn = 2.5;
    let dim = 0;

    // One of the areas that can be seen (any, if none can), by their shares.
    function pickArea() {
        const seen = AREAS.filter(canSee);
        const choices = seen.length ? seen : AREAS;
        let left = Math.random() * choices.reduce((sum, { share }) => sum + share, 0);
        return choices.find(({ share }) => (left -= share) < 0) ?? choices[0];
    }

    function launch() {
        const area = pickArea();
        const layer = Math.random() < FRONT_SHARE ? area.front : "back";
        const x = random(area.left, area.right);
        const fromX = x + random(-70, 70);
        rockets.push({
            layer,
            fromX: layer === "front" ? Math.min(fromX, FRONT_RIGHT_END) : fromX,
            x,
            y: random(area.top, area.bottom),
            age: 0,
            time: random(ROCKET_TIME.min, ROCKET_TIME.max),
            colors: pickRandom(COLORS)
        });
    }

    // One explosion: sparks spread evenly over a ball, seen from the side.
    function explode({ x, y, colors, layer }, { radius, count, life, streak = STREAK, flash = 1 }) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = radius * DRAG * Math.sqrt(1 - Math.random() ** 2) * random(0.86, 1);
            sparks.push({
                layer,
                x,
                y,
                speedX: Math.cos(angle) * speed,
                speedY: Math.sin(angle) * speed,
                color: colors[Math.random() < 0.7 ? 0 : 1],
                age: 0,
                life: random(life.min, life.max),
                streak,
                size: random(1.1, 2),
                twinkle: random(14, 30)
            });
        }
        flashes.push({ x, y, color: colors[0], size: flash, age: 0 });
    }

    function burst(rocket) {
        const radius = random(RADIUS.min, RADIUS.max);
        const count = Math.round(random(SPARKS.min, SPARKS.max));
        const kind = Math.random();
        if (kind < WILLOW_SHARE) {
            const life = { min: SPARK_LIFE.min * 1.5, max: SPARK_LIFE.max * 1.5 };
            explode({ ...rocket, colors: COLORS[0] }, { radius, count, life, streak: STREAK * 2 });
            return;
        }
        explode(rocket, { radius, count, life: SPARK_LIFE });
        if (kind < WILLOW_SHARE + CHAIN_SHARE) planChain(rocket, radius);
    }

    // The smaller explosions that follow a big one, all around it, one after the other.
    function planChain({ x, y, colors, layer }, radius) {
        const bursts = Math.round(random(CHAIN_BURSTS.min, CHAIN_BURSTS.max));
        const others = COLORS.filter(pair => pair !== colors);
        const smallColors = pickRandom(others);
        const start = Math.random() * Math.PI * 2;
        for (let i = 0; i < bursts; i++) {
            const angle = start + (i + random(-0.3, 0.3)) / bursts * Math.PI * 2;
            const reach = radius * random(CHAIN_REACH.min, CHAIN_REACH.max);
            planned.push({
                x: x + Math.cos(angle) * reach,
                y: y + Math.sin(angle) * reach,
                colors: smallColors,
                layer,
                wait: random(CHAIN_WAIT.min, CHAIN_WAIT.max)
            });
        }
    }

    return {
        startShow() {
            toLaunch += SHOW_ROCKETS;
            nextIn = 0;
        },

        // What happens without anyone pressing the button: "off", "occasional", or "nonstop", which is
        // a show that doesn't end.
        setMode(newMode) {
            if (newMode === mode) return;
            mode = newMode;
            nextIn = mode === "nonstop" ? 0 : random(CALM_WAIT.min, CALM_WAIT.max) / 2;
        },

        // Call once per frame, before drawing.
        update(elapsed) {
            nextIn -= elapsed;
            const isShow = toLaunch > 0 || mode === "nonstop";
            if (nextIn <= 0 && (isShow || mode === "occasional")) {
                launch();
                const wait = isShow ? SHOW_WAIT : CALM_WAIT;
                toLaunch = Math.max(0, toLaunch - 1);
                nextIn = random(wait.min, wait.max);
            }
            rockets = rockets.filter(rocket => {
                rocket.age += elapsed;
                if (rocket.age < rocket.time) return true;
                burst(rocket);
                return false;
            });
            planned = planned.filter(small => {
                small.wait -= elapsed;
                if (small.wait > 0) return true;
                explode(small, {
                    radius: random(SMALL.radius.min, SMALL.radius.max),
                    count: Math.round(random(SMALL.sparks.min, SMALL.sparks.max)),
                    life: SMALL.life,
                    flash: SMALL.flash
                });
                return false;
            });
            const dimTarget = sparks.length ? DIM : 0;
            dim += (dimTarget - dim) * (1 - Math.exp(-DIM_SPEED * elapsed));
            const slow = Math.exp(-DRAG * elapsed);
            sparks = sparks.filter(spark => {
                spark.age += elapsed;
                spark.speedX *= slow;
                spark.speedY = spark.speedY * slow + GRAVITY * elapsed;
                spark.x += spark.speedX * elapsed;
                spark.y += spark.speedY * elapsed;
                return spark.age < spark.life;
            });
            flashes = flashes.filter(flash => (flash.age += elapsed) < FLASH_TIME);
        },

        // Darkens the sky, from the top down. Drawn right behind the fireworks.
        drawDim(ctx) {
            if (dim < 0.01) return;
            const shade = ctx.createLinearGradient(0, 0, 0, GROUND);
            shade.addColorStop(0, `rgba(8, 10, 40, ${dim})`);
            shade.addColorStop(0.6, `rgba(8, 10, 40, ${dim * 0.8})`);
            shade.addColorStop(1, "rgba(8, 10, 40, 0)");
            ctx.fillStyle = shade;
            ctx.fillRect(-300, -200, 2900, GROUND + 200);
        },

        // Drawn layer by layer: "back" is behind the scenery, "behindBuildings" in front of all of it
        // except the big buildings, "front" in front of everything.
        draw(ctx, layer) {
            const shownRockets = rockets.filter(rocket => rocket.layer === layer);
            const shownSparks = sparks.filter(spark => spark.layer === layer);
            if (!shownRockets.length && !shownSparks.length) return;
            const ground = layer === "back" ? GROUND : FRONT_GROUND;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.lineCap = "round";
            shownRockets.forEach(({ fromX, x, y, age, time }) => {
                const place = share => {
                    const up = 1 - (1 - share) ** 2;        // slows down near the top
                    return [fromX + (x - fromX) * up, ground + (y - ground) * up];
                };
                const share = age / time;
                for (let i = 0; i < 6; i++) {
                    ctx.beginPath();
                    ctx.moveTo(...place(Math.max(0, share - i * 0.022)));
                    ctx.lineTo(...place(Math.max(0, share - (i + 1) * 0.022)));
                    ctx.strokeStyle = `rgba(255, 206, 130, ${0.85 * (1 - i / 6)})`;
                    ctx.lineWidth = 3 - i * 0.35;
                    ctx.stroke();
                }
            });
            groupSparks(shownSparks).forEach(({ color, alpha, width, sparks: group }) => {
                ctx.beginPath();
                group.forEach(({ x, y, speedX, speedY, streak }) => {
                    ctx.moveTo(x, y);
                    ctx.lineTo(x - speedX * streak - 0.01, y - speedY * streak);
                });
                // A wide soft line for the glow, then the sparks themselves.
                ctx.globalCompositeOperation = "lighter";
                ctx.strokeStyle = `rgba(${color}, ${alpha * 0.16})`;
                ctx.lineWidth = width * 3.4;
                ctx.stroke();
                ctx.globalCompositeOperation = "source-over";
                ctx.strokeStyle = `rgba(${color}, ${alpha})`;
                ctx.lineWidth = width;
                ctx.stroke();
                // Their bright heads.
                ctx.fillStyle = `rgba(255, 250, 232, ${alpha})`;
                ctx.beginPath();
                group.forEach(({ x, y, size }) => {
                    ctx.moveTo(x, y);
                    ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
                });
                ctx.fill();
            });
            ctx.restore();
        },

        // The light an explosion throws on everything around it. Drawn over the whole scene.
        drawFlashes(ctx) {
            if (!flashes.length) return;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            flashes.forEach(({ x, y, color, size, age }) => {
                const radius = FLASH_RADIUS * Math.sqrt(size);
                ctx.globalAlpha = Math.max(0, size * Math.min(1, age / 0.05) * (1 - age / FLASH_TIME) ** 2);
                ctx.drawImage(getFlashImage(color), x - radius, y - radius, radius * 2, radius * 2);
            });
            ctx.restore();
        }
    };
}
