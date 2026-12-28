// ---------------------------------------------------------------------------
// Christmas snowfall for the homepage and the project pages.
// Draws everything on one fixed, click-through <canvas> that covers the screen. It
// all lives in screen coordinates, so scrolling the page never moves, speeds up or
// resets it. The #snow-overlay rule in each page's stylesheet decides the layer:
// in front of the homepage (home_page_style.css), but behind the content of project
// pages (project_page_style.css) so it never covers a game or tool.
//
// Santa only flies on pages whose script tag names his image (the homepage):
//   <script src="assets/js/snowfall.js" data-santa="assets/img/theme/Christmas/santacart.png">
// A data-tree image works the same way: a small tree in the bottom right corner (desktop only).
// data-fireworks (no value) adds fireworks around New Year.
//
// It also dresses up the page: during the season, any element with data-christmas-src,
// data-christmas-alt or data-christmas-text gets that value in place of its normal
// src, alt or text (the homepage's logo and title use this). Around New Year,
// data-newyear-src, -alt and -text go on top of that in the same way. A picture with a
// year drawn in it also needs data-newyear-only="2027": in any other year it is skipped
// and the Christmas one stays.
// ---------------------------------------------------------------------------
(function () {
    // The whole Christmas theme (snow, Santa, wreath and greeting) turns itself on for
    // these dates every year, both days included. Outside them the site is back to normal,
    // so nothing has to be removed or re-added. Dates use the visitor's clock; month is 1-12.
    const SEASON_START = { month: 12, day: 1 };
    const SEASON_END = { month: 1, day: 3 };
    // The fireworks and the New Year logo and greeting. Keep these dates inside the season above.
    const NEW_YEAR_START = { month: 12, day: 31 };
    const NEW_YEAR_END = { month: 1, day: 3 };

    const AREA_PER_FLAKE = 13000;      // one flake per this many px² of screen
    const MIN_FLAKES = 28;
    const MAX_FLAKES = 130;
    const CRYSTAL_SHARE = 0.4;         // the rest are plain soft dots
    const SPRITE_SIZE = 64;            // px; flakes are pre-drawn once at this size
    const MAX_FRAME_TIME = 0.05;       // s; stops flakes jumping after a hidden tab

    // The page background is nearly white, so pure white flakes would be invisible:
    // these are the palest icy blues that still show there. (No outline: at this small
    // size it fills the gaps between the branches and the flakes look like gears.)
    const CRYSTAL_COLOR = "rgb(185, 217, 244)";
    const DOT_COLOR = "rgba(195, 222, 246, 1)";
    const DOT_FADE = "rgba(195, 222, 246, 0)";

    // Sparkles: tiny white glints flash at different spots on each flake. They only
    // recolour the flake itself, so the snowflake's shape never changes.
    const SPARKLE_LOOP = { min: 2.2, max: 3.6 };       // seconds for a flake's full set of glints
    const TRAIL_SPARKLE_LOOP = { min: 1.3, max: 2 };   // Santa's trail glitters faster
    // Slightly see-through: solid white looks like a bite out of the flake on the pale page.
    const SPARKLE_COLOR = "rgba(255, 255, 255, 0.85)";
    const SPARKLE_CLEAR = "rgba(255, 255, 255, 0)";
    const SPARKLE_FRAMES = 48;                 // pre-drawn steps of one loop
    const GLINT_LENGTH = 0.13;                 // share of the loop one glint is lit
    const GLINT_SIZE = 0.21;                   // glint radius as a share of the flake's
    // Where glints appear, in the order they flash: which of the six arms, and how
    // far out along it (0 = centre, 1 = tip).
    const GLINTS = [
        { arm: 0, distance: 0.75 }, { arm: 2, distance: 0.45 }, { arm: 4, distance: 0.8 },
        { arm: 1, distance: 0.6 }, { arm: 5, distance: 0.35 }, { arm: 3, distance: 0.7 },
        { arm: 0, distance: 0.1 }, { arm: 2, distance: 0.8 }
    ];

    // Santa's flyover (times in seconds, sizes in px)
    const SANTA_IMAGE = document.currentScript?.dataset.santa; // drawn facing left
    const SANTA_WIDTH = 180;                   // the same on every screen, reindeer included
    const SANTA_ZONE = 0.4;                    // he stays in this top share of the screen
    const SANTA_MAX_SLOPE = 0.45;              // steepest climb/descent of the arc
    const SANTA_FIRST_WAIT = 3;                // after the page loads
    const SANTA_WAIT = { min: 8, max: 20 };    // between two flights
    const SANTA_FLIGHT_TIME = { min: 6, max: 9 };
    const TRAIL_SPACING = 22;                  // one trail flake per this many px flown
    const TRAIL_STAY = 3;                      // trail flakes hang in place this long...
    const TRAIL_FADE = 2;                      // ...then take this long to vanish

    // Presents Santa drops on the way: they fall in a straight line, rocking gently.
    // On desktop they land on the bottom of the screen and stay there until the visitor
    // leaves the page; on touch devices they fall off the screen.
    const PRESENT_EVERY = { min: 0.7, max: 1.8 };  // seconds between two drops
    const PRESENT_SIZE = { min: 20, max: 30 };     // px
    const PRESENT_SPEED = { min: 80, max: 120 };   // px per second
    const PRESENT_TILT = 0.24;                     // furthest lean to each side (radians)
    const PRESENT_BASE = 0.44;                     // centre to bottom of the box, as a share of its size
    const PRESENT_SETTLE = 6;                      // how quickly the landing wobble dies out
    const PRESENT_BURIED_WITHIN = 3;               // px; see landPresent()
    const PRESENT_COLORS = [                       // no white: it vanishes on the pale page
        { box: "#e23b3b", ribbon: "#ffd35c" },
        { box: "#2fa35a", ribbon: "#ff5a5a" },
        { box: "#3b82e0", ribbon: "#ffd35c" },
        { box: "#9a55d6", ribbon: "#ff9ecb" },
        { box: "#ffb52e", ribbon: "#d93636" },
        { box: "#f06aa8", ribbon: "#8a3fc4" }
    ];

    // The Christmas tree in the bottom right corner, five average presents tall.
    const TREE_IMAGE = document.currentScript?.dataset.tree;
    const TREE_HEIGHT = 5 * (PRESENT_SIZE.min + PRESENT_SIZE.max) / 2;
    const TREE_MARGIN = 12;                        // px from the right edge

    // Clicking the tree makes it bounce like a squishy ball: a quick zoom in and out that
    // dies away. Height and width are two springs of slightly different speed, which is
    // what makes it look soft instead of like a plain zoom.
    const TREE_BOUNCE_HEIGHT = 5;                  // bounces per second
    const TREE_BOUNCE_WIDTH = 4.2;
    const TREE_BOUNCE_FORCE = 8;                   // how hard a click squeezes it
    const TREE_SHRINK = 0.5;                       // share of the squeeze that shows; lower = shrinks less
    const TREE_BOUNCE_FADE = 14;                   // higher = settles sooner
    const TREE_BOUNCE_LIMIT = 0.25;                // largest change in size, however fast the clicks
    const TREE_BOUNCE_STEP = 1 / 240;              // seconds; small steps keep the springs steady

    // Easter egg: click the tree this many times within this many seconds and every present
    // in the bottom row blows up into confetti, one after another, starting next to the tree.
    const EGG_CLICKS = 10;
    const EGG_TIME = 5;                            // seconds
    const BUBBLE_FROM = 5;                         // the tree's "Tap me" bubble shows from this many landed presents
    const EGG_FOUND_KEY = "christmas_egg_found";   // localStorage: set by the first blast, retires the bubble
    const BUBBLE_GAP = 16;                         // px between the bubble and the top of the tree
    const BLAST_SPREAD_TIME = 0.9;                 // seconds for the blast to cross the whole screen
    const PUFF_TIME = 0.35;                        // seconds the glow of one pop lasts
    const CONFETTI_PER_PRESENT = 16;
    const CONFETTI_LIMIT = 1200;                   // pieces in one blast, shared out over a long row
    const CONFETTI_SPEED = { min: 140, max: 430 }; // px per second
    const CONFETTI_GRAVITY = 620;                  // px per second, per second
    const CONFETTI_LIFE = { min: 1, max: 1.8 };    // seconds

    // Blinking bulbs on the tree, each fading on and off at its own pace.
    const LIGHT_SIZE = 13;                         // px, glow included
    const LIGHT_BLINK = { min: 1.6, max: 3 };      // seconds for one on-and-off
    const LIGHT_DIMMEST = 0.12;                    // brightness while "off" (0-1)
    const LIGHT_COLORS = ["255, 45, 45", "40, 225, 80", "60, 135, 255"];   // red, green, blue
    const LIGHT_SPOTS = [       // [across, down] as shares of the tree image, along its painted strings
        [0.49, 0.18],
        [0.58, 0.28], [0.44, 0.30],
        [0.66, 0.33], [0.49, 0.37], [0.31, 0.39],
        [0.59, 0.43], [0.28, 0.47], [0.35, 0.54],
        [0.50, 0.59], [0.60, 0.64], [0.22, 0.65], [0.68, 0.68],
        [0.36, 0.76], [0.48, 0.77], [0.85, 0.80], [0.60, 0.80], [0.19, 0.81], [0.71, 0.83]
    ];

    // The same bulbs on the garland in the homepage's top left corner. The garland itself is
    // plain CSS (home_page_style.css), so its size and place are read from there. The spots
    // follow its branch from the bottom end, round the corner, to the right end.
    const GARLAND_LIGHT_SIZE = 0.052;              // share of the garland's width, glow included...
    const GARLAND_LIGHT_MIN = 10;                  // ...but at least this many px
    const GARLAND_LIGHT_SPOTS = [
        [0.09, 0.95], [0.09, 0.90], [0.12, 0.84], [0.11, 0.78], [0.14, 0.72], [0.12, 0.65],
        [0.17, 0.57], [0.15, 0.52], [0.19, 0.47], [0.15, 0.40], [0.14, 0.34], [0.09, 0.22],
        [0.23, 0.12], [0.28, 0.15], [0.33, 0.20], [0.39, 0.22], [0.44, 0.25], [0.55, 0.25],
        [0.58, 0.29], [0.64, 0.23], [0.69, 0.21], [0.74, 0.17], [0.78, 0.14], [0.84, 0.10],
        [0.90, 0.09]
    ];

    // Fireworks: a rocket climbs from a random spot along the bottom and bursts at a random
    // height. Strong colours only, because pale ones vanish on the light page.
    // On desktop they keep to the empty sides next to the page's content; phones have no
    // such space, so there they use the full width.
    const HAS_FIREWORKS = document.currentScript?.dataset.fireworks !== undefined;
    const ROCKET_WAIT = { min: 1.5, max: 4.5 };    // seconds between two launches
    const ROCKET_SPEED = { min: 420, max: 600 };   // px per second on average; it slows down near the top
    const ROCKET_DRIFT = 60;                       // px it can lean to either side on the way up
    const BURST_HEIGHT = { min: 0.4, max: 0.9 };   // how high up the screen it bursts (0 = bottom, 1 = top)
    const BURST_RADIUS = { min: 0.14, max: 0.25 };  // share of the screen's shorter side...
    const BURST_RADIUS_MIN = 80;                   // ...but at least this many px
    const SIDE_CONTENT = "#header .inner";         // the element whose edges mark where the sides end
    const SIDE_MIN = 0.12;                         // narrowest side, as a share of the screen's width
    const SIDE_BURST = 0.34;                       // biggest burst radius, as a share of the side; under 0.5
                                                   // leaves room for the rockets to spread out
    const BURST_SPARKS = { min: 70, max: 110 };
    const SPARK_LIFE = { min: 0.9, max: 1.6 };     // seconds
    const SPARK_DRAG = 2.6;                        // higher = sparks stop sooner
    const SPARK_GRAVITY = 70;                      // px per second, per second
    const SPARK_STREAK = 0.11;                     // seconds of flight drawn as a line behind each spark
    const EMBER_EVERY = 0.025;                     // seconds between the embers a rocket leaves behind
    const EMBER_COLOR = "#ff9d2e";
    const FIREWORK_COLORS = [                      // [most sparks, the rest]
        ["#e8262d", "#ffb300"],
        ["#12a150", "#e8262d"],
        ["#1f6fe5", "#19b5d8"],
        ["#9b35d9", "#ff4fa0"],
        ["#ff8a00", "#e8262d"],
        ["#ec2f8c", "#1f6fe5"]
    ];

    // Browsers can block localStorage; the bubble then only stays away until the next page load.
    function wasEggFound() {
        try {
            return localStorage.getItem(EGG_FOUND_KEY) !== null;
        } catch {
            return false;
        }
    }

    function rememberEggFound() {
        try {
            localStorage.setItem(EGG_FOUND_KEY, "1");
        } catch {
            // Nothing to do: see wasEggFound().
        }
    }

    const random = (min, max) => min + Math.random() * (max - min);

    // For periods that wrap around New Year: after the start OR before the end.
    function isBetween(date, start, end) {
        const toNumber = ({ month, day }) => month * 100 + day;
        const today = toNumber({ month: date.getMonth() + 1, day: date.getDate() });
        return today >= toNumber(start) || today <= toNumber(end);
    }

    function createSprite(draw) {
        const sprite = document.createElement("canvas");
        sprite.width = SPRITE_SIZE;
        sprite.height = SPRITE_SIZE;
        const ctx = sprite.getContext("2d");
        ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
        draw(ctx, SPRITE_SIZE / 2);
        return sprite;
    }

    // A bulb: white-hot centre, coloured body, soft glow around it.
    function drawLight(ctx, radius, color) {
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
        gradient.addColorStop(0.14, `rgba(${color}, 1)`);
        gradient.addColorStop(0.36, `rgba(${color}, 0.95)`);
        gradient.addColorStop(0.5, `rgba(${color}, 0.4)`);
        gradient.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    // The warm glow of a present blowing up.
    function drawPuff(ctx, radius) {
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, "rgba(255, 250, 225, 0.95)");
        gradient.addColorStop(0.35, "rgba(255, 205, 95, 0.75)");
        gradient.addColorStop(0.7, "rgba(255, 140, 60, 0.3)");
        gradient.addColorStop(1, "rgba(255, 140, 60, 0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    function drawDot(ctx, radius) {
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, DOT_COLOR);
        gradient.addColorStop(0.6, DOT_COLOR);
        gradient.addColorStop(1, DOT_FADE);
        ctx.fillStyle = gradient;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    // Classic six-armed snowflake. Only one pair of branches per arm, so the gaps
    // stay open and it still reads as a snowflake when it's tiny.
    function drawCrystal(ctx, radius) {
        const arm = radius * 0.88;
        const fork = -arm * 0.58;              // where the branches leave the arm
        const branch = arm * 0.27;
        ctx.strokeStyle = CRYSTAL_COLOR;
        ctx.lineWidth = radius * 0.12;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -arm);
            ctx.moveTo(-branch, fork - branch);
            ctx.lineTo(0, fork);
            ctx.lineTo(branch, fork - branch);
            ctx.rotate(Math.PI / 3);
        }
        ctx.stroke();
    }

    // A wrapped box with a lid, a ribbon down the middle and a bow on top.
    function drawPresent(ctx, radius, { box, ribbon }) {
        const rect = (x, y, w, h) => ctx.fillRect(x * radius, y * radius, w * radius, h * radius);

        ctx.fillStyle = box;
        rect(-0.68, -0.1, 1.36, 0.98);              // box
        rect(-0.8, -0.38, 1.6, 0.34);               // lid
        ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
        rect(-0.68, -0.04, 1.36, 0.09);             // shadow under the lid

        ctx.fillStyle = ribbon;
        rect(-0.15, -0.38, 0.3, 1.26);
        ctx.strokeStyle = ribbon;
        ctx.lineWidth = radius * 0.15;
        [-1, 1].forEach(side => {                   // the two loops of the bow
            ctx.beginPath();
            ctx.ellipse(side * radius * 0.29, -radius * 0.6, radius * 0.27, radius * 0.16,
                side * -0.45, 0, Math.PI * 2);
            ctx.stroke();
        });
    }

    // How bright a glint is at a moment of the loop (both 0-1): a quick, sharp flash.
    function getGlintStrength(loopProgress, glintStart) {
        const lit = (loopProgress - glintStart + 1) % 1 / GLINT_LENGTH;
        return lit < 1 ? Math.sin(Math.PI * lit) ** 2 : 0;
    }

    function drawGlint(ctx, radius, { arm, distance }, strength) {
        const angle = arm * Math.PI / 3;
        const x = Math.sin(angle) * distance * radius * 0.88;   // 0.88: arm length in drawCrystal
        const y = -Math.cos(angle) * distance * radius * 0.88;
        const size = radius * GLINT_SIZE;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
        gradient.addColorStop(0, SPARKLE_COLOR);
        gradient.addColorStop(0.4, SPARKLE_COLOR);
        gradient.addColorStop(1, SPARKLE_CLEAR);
        ctx.globalAlpha = strength;
        ctx.fillStyle = gradient;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }

    // Pre-draw one loop of a flake twinkling. "source-atop" paints only where the
    // flake already has pixels.
    function createSparkleFrames(sprite) {
        return Array.from({ length: SPARKLE_FRAMES }, (_, frame) => createSprite((ctx, radius) => {
            ctx.drawImage(sprite, -radius, -radius);
            ctx.globalCompositeOperation = "source-atop";
            GLINTS.forEach((glint, i) => {
                const strength = getGlintStrength(frame / SPARKLE_FRAMES, i / GLINTS.length);
                if (strength) drawGlint(ctx, radius, glint, strength);
            });
        }));
    }

    // One kind of flake: its normal picture plus the twinkling versions of it.
    function createFlakeShape(draw) {
        const plain = createSprite(draw);
        return { plain, sparkle: createSparkleFrames(plain) };
    }

    // Random rhythm for one flake, so they never twinkle in step with each other.
    function createSparkleTiming({ min, max }) {
        const sparkleLoop = random(min, max);
        return { sparkleLoop, sparkleOffset: random(0, sparkleLoop) };
    }

    // The picture a flake shows right now.
    function getFlakeSprite({ shape, sparkleLoop, sparkleOffset }, seconds, isCalm) {
        if (isCalm) return shape.plain;
        const loopProgress = (seconds + sparkleOffset) % sparkleLoop / sparkleLoop;
        return shape.sparkle[Math.floor(loopProgress * SPARKLE_FRAMES)];
    }

    function startSnow() {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.id = "snow-overlay";
        canvas.setAttribute("aria-hidden", "true");
        document.body.appendChild(canvas);

        const dotShape = createFlakeShape(drawDot);
        const crystalShape = createFlakeShape(drawCrystal);
        // Visitors who ask their system for less motion get a sparser, slower
        // snowfall that drops straight down without swaying, spinning or sparkling.
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        // "Desktop" means a mouse or trackpad, so a narrow window on a computer counts too.
        const desktop = window.matchMedia("(hover: hover) and (pointer: fine)");

        let width = 0;
        let height = 0;
        let flakes = [];
        let lastTime = null;

        let flight = null;                 // Santa's current flight, null while he's away
        let nextFlightIn = Infinity;       // seconds; only counts down once his image loads
        let trail = [];
        let presents = [];                 // still falling
        let landedPresents = [];           // resting on the bottom of the screen
        let puffs = [];
        let confetti = [];
        let rockets = [];
        let sparks = [];
        const showFireworks = HAS_FIREWORKS && isBetween(new Date(), NEW_YEAR_START, NEW_YEAR_END);
        let nextRocketIn = random(ROCKET_WAIT.min, ROCKET_WAIT.max);
        let treeBubble = null;             // the "Tap me" bubble, once the tree is there
        let eggFound = wasEggFound();
        let treeClicks = [];               // times of the latest tree clicks, for the Easter egg

        const santaImage = new Image();
        santaImage.onload = () => { nextFlightIn = SANTA_FIRST_WAIT; };
        if (SANTA_IMAGE) santaImage.src = SANTA_IMAGE;
        const treeImage = new Image();
        treeImage.addEventListener("load", () => {
            addTreeClickArea();
            addTreeBubble();
        });
        if (TREE_IMAGE && desktop.matches) treeImage.src = TREE_IMAGE;
        const treeSprings = {
            height: { stretch: 0, speed: 0, rate: TREE_BOUNCE_HEIGHT },
            width: { stretch: 0, speed: 0, rate: TREE_BOUNCE_WIDTH }
        };
        const lightSprites = LIGHT_COLORS.map(color =>
            createSprite((spriteCtx, radius) => drawLight(spriteCtx, radius, color)));
        const createLights = spots => spots.map(([across, down], index) => ({
            across,
            down,
            sprite: lightSprites[index % lightSprites.length],
            blinkSpeed: Math.PI * 2 / random(LIGHT_BLINK.min, LIGHT_BLINK.max),
            blinkPhase: random(0, Math.PI * 2)
        }));
        const treeLights = createLights(LIGHT_SPOTS);
        const garlandLights = createLights(GARLAND_LIGHT_SPOTS);
        let garlandBox = null;             // where the garland is, null on pages and screens without it
        const presentSprites = PRESENT_COLORS.map(colors =>
            createSprite((spriteCtx, radius) => drawPresent(spriteCtx, radius, colors)));
        const puffSprite = createSprite(drawPuff);

        // depth 0 = far away (small, slow, faint), 1 = close (big, fast, clear)
        function createFlake() {
            const depth = Math.random();
            const isCrystal = Math.random() < CRYSTAL_SHARE;
            return {
                shape: isCrystal ? crystalShape : dotShape,
                size: isCrystal ? 15 + depth * 12 : 5 + depth * 7,
                speed: 28 + depth * 55 + random(0, 18),     // px per second
                alpha: 0.65 + depth * 0.3,
                x: Math.random() * width,
                y: Math.random() * height,
                swayWidth: random(8, 30),
                swaySpeed: random(0.4, 1.1),
                swayPhase: random(0, Math.PI * 2),
                angle: random(0, Math.PI * 2),
                spin: random(-0.7, 0.7),                    // radians per second
                ...createSparkleTiming(SPARKLE_LOOP)
            };
        }

        // Send a flake that left the bottom back above the top, as a new random one.
        function respawnAtTop(flake) {
            Object.assign(flake, createFlake());
            flake.y = -flake.size - random(0, height * 0.15);
        }

        function resize() {
            const newWidth = canvas.clientWidth;
            const newHeight = canvas.clientHeight;
            if (!newWidth || !newHeight) return;

            const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(newWidth * pixelRatio);
            canvas.height = Math.round(newHeight * pixelRatio);
            ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            ctx.imageSmoothingQuality = "high"; // keeps the shrunken Santa image crisp

            // Keep existing flakes spread across the new size.
            [...flakes, ...trail, ...presents, ...landedPresents].forEach(flake => {
                flake.x *= newWidth / width;
                flake.y *= newHeight / height;
            });
            width = newWidth;
            height = newHeight;
            garlandBox = measureGarland();

            const wanted = Math.round(width * height / AREA_PER_FLAKE);
            const count = Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, wanted));
            flakes.length = Math.min(flakes.length, count);
            while (flakes.length < count) flakes.push(createFlake());
        }

        function drawSprite(sprite, x, y, size, angle, alpha) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
            ctx.restore();
        }

        function drawFlake(flake, seconds, isCalm) {
            const sway = isCalm ? 0
                : Math.sin(seconds * flake.swaySpeed + flake.swayPhase) * flake.swayWidth;
            const sprite = getFlakeSprite(flake, seconds, isCalm);
            drawSprite(sprite, flake.x + sway, flake.y, flake.size, flake.angle, flake.alpha);
        }

        // A flight only stores random shares (0-1), not pixels, so its path adapts
        // if the screen is resized or rotated while Santa is in the air.
        function createFlight() {
            return {
                direction: Math.random() < 0.5 ? 1 : -1,    // 1 = left to right
                duration: random(SANTA_FLIGHT_TIME.min, SANTA_FLIGHT_TIME.max),
                progress: 0,
                arcShare: random(0.65, 1),
                heightShare: Math.random(),
                distanceSinceFlake: 0,
                nextPresentIn: random(PRESENT_EVERY.min, PRESENT_EVERY.max)
            };
        }

        // Where Santa is right now: the centre of the image, its size and its tilt.
        function getSantaPose({ direction, progress, arcShare, heightShare }) {
            const zone = height * SANTA_ZONE;
            const santaWidth = Math.min(SANTA_WIDTH, zone * 1.1);   // smaller only on very short screens
            const santaHeight = santaWidth * santaImage.naturalHeight / santaImage.naturalWidth;
            const travel = width + santaWidth;              // fully off-screen at both ends

            // Half the image's height at its steepest tilt; the rest of the zone is
            // free for the arc itself and for a random starting height.
            const maxTilt = Math.atan(SANTA_MAX_SLOPE);
            const reach = (santaWidth * Math.sin(maxTilt) + santaHeight * Math.cos(maxTilt)) / 2;
            const room = Math.max(0, zone - reach * 2);
            const arc = Math.min(room, travel * SANTA_MAX_SLOPE / 4) * arcShare;
            const peakY = reach + (room - arc) * heightShare;

            // Parabola: 1 at both edges of the screen, 0 at the peak in the middle.
            const offset = progress * 2 - 1;
            const slope = 4 * arc * offset / travel;
            return {
                x: width / 2 + direction * offset * travel / 2,
                y: peakY + arc * offset * offset,
                angle: Math.atan(slope) * direction,
                width: santaWidth,
                height: santaHeight,
                travel
            };
        }

        // Drop a flake at a random spot behind the sleigh.
        function addTrailFlake(pose, direction) {
            const behind = -direction * pose.width * random(0.4, 0.48);
            const below = pose.height * random(-0.1, 0.45);
            const isCrystal = Math.random() < 0.6;
            trail.push({
                shape: isCrystal ? crystalShape : dotShape,
                size: isCrystal ? random(13, 18) : random(4, 8),
                x: pose.x + behind * Math.cos(pose.angle) - below * Math.sin(pose.angle),
                y: pose.y + behind * Math.sin(pose.angle) + below * Math.cos(pose.angle),
                angle: random(0, Math.PI * 2),
                alpha: random(0.45, 0.8),
                age: 0,
                ...createSparkleTiming(TRAIL_SPARKLE_LOOP)
            });
        }

        function updateTrail(elapsed, seconds, isCalm) {
            trail.forEach(flake => { flake.age += elapsed; });
            trail = trail.filter(flake => flake.age < TRAIL_STAY + TRAIL_FADE);
            trail.forEach(flake => {
                const fade = 1 - Math.max(0, flake.age - TRAIL_STAY) / TRAIL_FADE;
                const sprite = getFlakeSprite(flake, seconds, isCalm);
                drawSprite(sprite, flake.x, flake.y, flake.size, flake.angle, flake.alpha * fade);
            });
        }

        // Let a present go from the sleigh, which is the back part of Santa's image.
        function dropPresent(pose, direction) {
            const behind = -direction * pose.width * 0.35;
            const x = pose.x + behind * Math.cos(pose.angle);
            if (x < PRESENT_SIZE.max || x > width - PRESENT_SIZE.max) return;   // would be cut off by the edge
            const style = Math.floor(Math.random() * PRESENT_COLORS.length);
            presents.push({
                sprite: presentSprites[style],
                colors: Object.values(PRESENT_COLORS[style]),
                size: random(PRESENT_SIZE.min, PRESENT_SIZE.max),
                speed: random(PRESENT_SPEED.min, PRESENT_SPEED.max),
                x,
                y: pose.y + behind * Math.sin(pose.angle) + pose.height * 0.2,
                tiltSpeed: random(2, 3.2),
                tiltPhase: random(0, Math.PI * 2)
            });
        }

        function getPresentTilt(present, seconds) {
            return Math.sin(seconds * present.tiltSpeed + present.tiltPhase) * PRESENT_TILT;
        }

        // A present that lands on the same spot as an older one of its size or smaller
        // hides it completely, so the older one is dropped. That way the row can grow for
        // hours without slowing the page down.
        function landPresent(present, seconds) {
            landedPresents = landedPresents.filter(older =>
                Math.abs(older.x - present.x) > PRESENT_BURIED_WITHIN || older.size > present.size);
            landedPresents.push({ ...present, landingTilt: getPresentTilt(present, seconds), restingFor: 0 });
        }

        function lightTheFuses() {
            const pieces = Math.max(2, Math.min(CONFETTI_PER_PRESENT, Math.round(CONFETTI_LIMIT / landedPresents.length)));
            landedPresents.forEach(present => {
                present.explodesIn = (1 - present.x / width) * BLAST_SPREAD_TIME + random(0, 0.08);
                present.confettiPieces = pieces;
            });
        }

        function countTreeClick() {
            const now = performance.now() / 1000;
            treeClicks = treeClicks.filter(time => now - time <= EGG_TIME);
            treeClicks.push(now);
            if (treeClicks.length < EGG_CLICKS || !landedPresents.length) return;
            treeClicks = [];
            eggFound = true;
            rememberEggFound();
            lightTheFuses();
        }

        function explodePresent(present) {
            const y = height - present.size * PRESENT_BASE;
            puffs.push({ x: present.x, y, size: present.size, age: 0 });
            for (let i = 0; i < present.confettiPieces; i++) {
                const direction = random(-Math.PI * 0.92, -Math.PI * 0.08);     // upwards, fanned out
                const speed = random(CONFETTI_SPEED.min, CONFETTI_SPEED.max);
                confetti.push({
                    x: present.x,
                    y,
                    speedX: Math.cos(direction) * speed * 0.6,
                    speedY: Math.sin(direction) * speed,
                    angle: random(0, Math.PI * 2),
                    spin: random(-12, 12),
                    size: random(4, 8),
                    color: present.colors[i % present.colors.length],
                    age: 0,
                    life: random(CONFETTI_LIFE.min, CONFETTI_LIFE.max)
                });
            }
        }

        function updateExplosions(elapsed) {
            landedPresents = landedPresents.filter(present => {
                if (present.explodesIn === undefined) return true;
                present.explodesIn -= elapsed;
                if (present.explodesIn > 0) return true;
                explodePresent(present);
                return false;
            });

            puffs = puffs.filter(puff => (puff.age += elapsed) < PUFF_TIME);
            puffs.forEach(puff => {
                const progress = puff.age / PUFF_TIME;
                drawSprite(puffSprite, puff.x, puff.y, puff.size * (1 + progress * 1.8), 0, 1 - progress);
            });

            confetti = confetti.filter(piece => (piece.age += elapsed) < piece.life && piece.y < height + piece.size);
            confetti.forEach(piece => {
                piece.speedY += CONFETTI_GRAVITY * elapsed;
                piece.x += piece.speedX * elapsed;
                piece.y += piece.speedY * elapsed;
                piece.angle += piece.spin * elapsed;
                ctx.save();
                ctx.globalAlpha = Math.min(1, (piece.life - piece.age) * 3);    // fades at the very end
                ctx.translate(piece.x, piece.y);
                ctx.rotate(piece.angle);
                ctx.fillStyle = piece.color;
                ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
                ctx.restore();
            });
        }

        function updateLandedPresents(elapsed) {
            landedPresents.forEach(present => {
                // Wobble a little, less and less, until it stands upright.
                present.restingFor += elapsed;
                const wobble = Math.cos(present.restingFor * 14) * Math.exp(-present.restingFor * PRESENT_SETTLE);
                const y = height - present.size * PRESENT_BASE;
                drawSprite(present.sprite, present.x, y, present.size, present.landingTilt * wobble, 1);
            });
        }

        function updatePresents(elapsed, seconds) {
            updateLandedPresents(elapsed);
            updateExplosions(elapsed);
            updateTreeBubble();
            presents = presents.filter(present => {
                present.y += present.speed * elapsed;
                if (desktop.matches && present.y >= height - present.size * PRESENT_BASE) {
                    landPresent(present, seconds);
                    return false;
                }
                return present.y < height + present.size;
            });
            presents.forEach(present => {
                drawSprite(present.sprite, present.x, present.y, present.size, getPresentTilt(present, seconds), 1);
            });
        }

        function updateSanta(elapsed) {
            if (!flight) {
                nextFlightIn -= elapsed;
                if (nextFlightIn > 0) return;
                flight = createFlight();
            }

            const step = elapsed / flight.duration;
            flight.progress += step;
            if (flight.progress >= 1) {
                flight = null;
                nextFlightIn = random(SANTA_WAIT.min, SANTA_WAIT.max);
                return;
            }

            const pose = getSantaPose(flight);
            flight.distanceSinceFlake += step * pose.travel;
            while (flight.distanceSinceFlake >= TRAIL_SPACING) {
                flight.distanceSinceFlake -= TRAIL_SPACING;
                addTrailFlake(pose, flight.direction);
            }
            flight.nextPresentIn -= elapsed;
            if (flight.nextPresentIn <= 0) {
                flight.nextPresentIn = random(PRESENT_EVERY.min, PRESENT_EVERY.max);
                dropPresent(pose, flight.direction);
            }

            ctx.save();
            ctx.translate(pose.x, pose.y);
            ctx.rotate(pose.angle);
            ctx.scale(-flight.direction, 1);                // mirror him when flying right
            ctx.drawImage(santaImage, -pose.width / 2, -pose.height / 2, pose.width, pose.height);
            ctx.restore();
        }

        // Reduced motion keeps the bulbs on without blinking.
        function getLightBrightness(light, seconds, isCalm) {
            if (isCalm) return 1;
            const wave = (Math.sin(seconds * light.blinkSpeed + light.blinkPhase) + 1) / 2;
            const eased = wave * wave * (3 - 2 * wave);     // lingers on and off, so it reads as blinking
            return LIGHT_DIMMEST + (1 - LIGHT_DIMMEST) * eased;
        }

        // Width of the empty space on each side of the content. A narrow window has hardly
        // any, so the fireworks then hug the edges of the screen instead.
        function getSideWidth() {
            const content = document.querySelector(SIDE_CONTENT);
            const space = content
                ? content.getBoundingClientRect().left + parseFloat(getComputedStyle(content).paddingLeft)
                : 0;
            return Math.max(space, width * SIDE_MIN);
        }

        // Where a rocket may fly: [left, right] for its path, and how big its burst may get.
        function getRocketZone() {
            const share = random(BURST_RADIUS.min, BURST_RADIUS.max);
            const radius = Math.max(BURST_RADIUS_MIN, Math.min(width, height) * share);
            if (!desktop.matches) return { left: width * 0.08, right: width * 0.92, radius };

            const side = getSideWidth();
            const fitting = Math.min(radius, side * SIDE_BURST);    // the whole burst stays beside the content
            const isLeft = Math.random() < 0.5;
            return isLeft
                ? { left: fitting, right: side - fitting, radius: fitting }
                : { left: width - side + fitting, right: width - fitting, radius: fitting };
        }

        function launchRocket() {
            const { left, right, radius } = getRocketZone();
            const startX = random(left, right);
            const endX = startX + random(-ROCKET_DRIFT, ROCKET_DRIFT);
            const burstY = height * (1 - random(BURST_HEIGHT.min, BURST_HEIGHT.max));
            rockets.push({
                startX,
                endX: Math.max(left, Math.min(right, endX)),
                burstY,
                radius,
                x: startX,
                y: height,
                climbed: 0,                         // 0-1
                duration: (height - burstY) / random(ROCKET_SPEED.min, ROCKET_SPEED.max),
                nextEmberIn: 0,
                colors: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]
            });
        }

        function addEmber(rocket) {
            sparks.push({
                x: rocket.x,
                y: rocket.y,
                speedX: random(-15, 15),
                speedY: random(20, 60),
                size: random(1.2, 2.2),
                color: EMBER_COLOR,
                age: 0,
                life: random(0.25, 0.5)
            });
        }

        function burstRocket({ x, y, radius, colors }) {
            const count = Math.round(random(BURST_SPARKS.min, BURST_SPARKS.max));
            for (let i = 0; i < count; i++) {
                const direction = (i + Math.random()) / count * Math.PI * 2;
                // Most sparks fly to the rim and some stay behind, so the ball looks filled.
                const reach = radius * (i % 3 ? random(0.65, 1) : random(0.15, 0.6));
                sparks.push({
                    x,
                    y,
                    speedX: Math.cos(direction) * reach * SPARK_DRAG,
                    speedY: Math.sin(direction) * reach * SPARK_DRAG,
                    size: random(2, 3.4),
                    color: colors[i % 3 ? 0 : 1],
                    age: 0,
                    life: random(SPARK_LIFE.min, SPARK_LIFE.max)
                });
            }
        }

        function updateRockets(elapsed) {
            nextRocketIn -= elapsed;
            if (nextRocketIn <= 0) {
                nextRocketIn = random(ROCKET_WAIT.min, ROCKET_WAIT.max);
                launchRocket();
            }
            rockets = rockets.filter(rocket => {
                rocket.climbed = Math.min(1, rocket.climbed + elapsed / rocket.duration);
                const eased = 1 - (1 - rocket.climbed) ** 2;            // fast start, slow near the top
                rocket.x = rocket.startX + (rocket.endX - rocket.startX) * eased;
                rocket.y = height + (rocket.burstY - height) * eased;
                if (rocket.climbed === 1) {
                    burstRocket(rocket);
                    return false;
                }
                rocket.nextEmberIn -= elapsed;
                if (rocket.nextEmberIn <= 0) {
                    rocket.nextEmberIn = EMBER_EVERY;
                    addEmber(rocket);
                }
                return true;
            });
        }

        function drawStreak(x, y, speedX, speedY, size, color, alpha) {
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = size;
            ctx.beginPath();
            ctx.moveTo(x - speedX * SPARK_STREAK, y - speedY * SPARK_STREAK);
            ctx.lineTo(x, y);
            ctx.stroke();
        }

        function updateFireworks(elapsed) {
            updateRockets(elapsed);
            const slowDown = Math.exp(-SPARK_DRAG * elapsed);
            sparks = sparks.filter(spark => (spark.age += elapsed) < spark.life);

            ctx.save();
            ctx.lineCap = "round";
            rockets.forEach(rocket => drawStreak(rocket.x, rocket.y, 0, -130, 4, rocket.colors[0], 1));
            sparks.forEach(spark => {
                spark.speedX *= slowDown;
                spark.speedY = spark.speedY * slowDown + SPARK_GRAVITY * elapsed;
                spark.x += spark.speedX * elapsed;
                spark.y += spark.speedY * elapsed;
                const alpha = Math.min(1, (1 - spark.age / spark.life) * 2);    // fades in its second half
                drawStreak(spark.x, spark.y, spark.speedX, spark.speedY, spark.size, spark.color, alpha);
            });
            ctx.restore();
        }

        function getTreeWidth() {
            return TREE_HEIGHT * treeImage.naturalWidth / treeImage.naturalHeight;
        }

        // The canvas lets every click through to the page, so the tree gets an invisible
        // element of its own to catch them. Its shape is in home_page_style.css.
        function addTreeClickArea() {
            const clickArea = document.createElement("div");
            clickArea.id = "christmas-tree-click-area";
            clickArea.setAttribute("aria-hidden", "true");      // just for fun, nothing to announce
            clickArea.style.width = `${getTreeWidth()}px`;
            clickArea.style.height = `${TREE_HEIGHT}px`;
            clickArea.style.right = `${TREE_MARGIN}px`;
            clickArea.addEventListener("click", tapTree);
            document.body.appendChild(clickArea);
        }

        function tapTree() {
            Object.values(treeSprings).forEach(spring => { spring.speed = -TREE_BOUNCE_FORCE; });
            countTreeClick();
        }

        // A hint for the Easter egg, shown until this visitor sets it off for the first time.
        // Tapping the bubble counts as tapping the tree.
        function addTreeBubble() {
            treeBubble = document.createElement("div");
            treeBubble.id = "christmas-tree-bubble";
            treeBubble.setAttribute("aria-hidden", "true");
            treeBubble.textContent = "Tap me";
            treeBubble.style.right = `${TREE_MARGIN + getTreeWidth() / 2}px`;       // centred by the CSS
            treeBubble.style.bottom = `${TREE_HEIGHT + BUBBLE_GAP}px`;
            treeBubble.addEventListener("click", tapTree);
            document.body.appendChild(treeBubble);
        }

        function updateTreeBubble() {
            if (!treeBubble) return;
            treeBubble.classList.toggle("is-visible", !eggFound && landedPresents.length >= BUBBLE_FROM);
        }

        function updateTreeSprings(elapsed) {
            Object.values(treeSprings).forEach(spring => {
                const stiffness = (Math.PI * 2 * spring.rate) ** 2;
                for (let left = elapsed; left > 0; left -= TREE_BOUNCE_STEP) {
                    const step = Math.min(left, TREE_BOUNCE_STEP);
                    spring.speed -= (stiffness * spring.stretch + TREE_BOUNCE_FADE * spring.speed) * step;
                    spring.stretch += spring.speed * step;
                }
                spring.stretch = Math.max(-TREE_BOUNCE_LIMIT, Math.min(TREE_BOUNCE_LIMIT, spring.stretch));
            });
        }

        // Shrinking is toned down, growing is not: the tree is small enough already.
        function getTreeScale({ stretch }) {
            return 1 + (stretch < 0 ? stretch * TREE_SHRINK : stretch);
        }

        function drawTree(elapsed, seconds, isCalm) {
            if (!treeImage.naturalWidth) return;            // not loaded, or not on this page
            updateTreeSprings(elapsed);
            const treeWidth = getTreeWidth();
            ctx.save();
            // Scale from the foot of the trunk, so the tree never leaves the ground.
            ctx.translate(width - TREE_MARGIN - treeWidth / 2, height);
            ctx.scale(getTreeScale(treeSprings.width), getTreeScale(treeSprings.height));
            ctx.drawImage(treeImage, -treeWidth / 2, -TREE_HEIGHT, treeWidth, TREE_HEIGHT);
            treeLights.forEach(light => {
                drawSprite(light.sprite, (light.across - 0.5) * treeWidth, (light.down - 1) * TREE_HEIGHT,
                    LIGHT_SIZE, 0, getLightBrightness(light, seconds, isCalm));
            });
            ctx.restore();
        }

        // The garland is the ::before of <body>; pages and screens without it do not have that image.
        function measureGarland() {
            const style = window.getComputedStyle(document.body, "::before");
            if (!style.backgroundImage.includes("garland")) return null;
            return {
                left: parseFloat(style.left),
                top: parseFloat(style.top),
                width: parseFloat(style.width),
                height: parseFloat(style.height)
            };
        }

        function drawGarlandLights(seconds, isCalm) {
            if (!garlandBox) return;
            const size = Math.max(GARLAND_LIGHT_MIN, garlandBox.width * GARLAND_LIGHT_SIZE);
            garlandLights.forEach(light => {
                drawSprite(light.sprite,
                    garlandBox.left + light.across * garlandBox.width,
                    garlandBox.top + light.down * garlandBox.height,
                    size, 0, getLightBrightness(light, seconds, isCalm));
            });
        }

        // Browsers pause requestAnimationFrame in hidden tabs, so no snow is
        // computed while nobody is looking.
        function animate(time) {
            const elapsed = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, MAX_FRAME_TIME);
            lastTime = time;

            const isCalm = reducedMotion.matches;
            const speedFactor = isCalm ? 0.5 : 1;
            const visibleCount = isCalm ? Math.ceil(flakes.length / 2) : flakes.length;

            ctx.clearRect(0, 0, width, height);
            // Flashes and bursts are what reduced motion is there to prevent, so these do follow it.
            if (showFireworks && !isCalm) updateFireworks(elapsed);     // furthest back
            drawTree(elapsed, time / 1000, isCalm);     // first, so the snow and the presents land in front of it
            drawGarlandLights(time / 1000, isCalm);
            for (let i = 0; i < visibleCount; i++) {
                const flake = flakes[i];
                flake.y += flake.speed * speedFactor * elapsed;
                if (!isCalm) flake.angle += flake.spin * elapsed;
                if (flake.y > height + flake.size) respawnAtTop(flake);
                drawFlake(flake, time / 1000, isCalm);
            }
            updateTrail(elapsed, time / 1000, isCalm);
            // Santa and his presents ignore reduced motion on purpose (so does the wreath in
            // home_page_style.css): some phones turn that setting on by themselves to save battery.
            updatePresents(elapsed, time / 1000);   // drawn first, so they come out from behind the sleigh
            updateSanta(elapsed);
            window.requestAnimationFrame(animate);
        }

        resize();
        window.addEventListener("resize", resize);
        // The Back button can bring a page back exactly as it was left; start it clean.
        window.addEventListener("pagehide", () => {
            presents = [];
            landedPresents = [];
            puffs = [];
            confetti = [];
        });
        window.requestAnimationFrame(animate);
    }

    function swapIn(theme, canUse = () => true) {
        ["src", "alt", "text"].forEach(name => {
            document.querySelectorAll(`[data-${theme}-${name}]`).forEach(element => {
                if (!canUse(element)) return;
                const value = element.getAttribute(`data-${theme}-${name}`);
                if (name === "text") element.textContent = value;
                else element.setAttribute(name, value);
            });
        });
    }

    function dressUpPage(today) {
        document.documentElement.classList.add("christmas");    // for seasonal CSS
        swapIn("christmas");
        if (!isBetween(today, NEW_YEAR_START, NEW_YEAR_END)) return;

        const isDecember = today.getMonth() === 11;
        const newYear = String(today.getFullYear() + (isDecember ? 1 : 0));
        swapIn("newyear", ({ dataset }) => !dataset.newyearOnly || dataset.newyearOnly === newYear);
    }

    const today = new Date();
    if (isBetween(today, SEASON_START, SEASON_END)) {
        dressUpPage(today);
        startSnow();
    }
})();
