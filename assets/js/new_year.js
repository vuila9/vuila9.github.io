// ---------------------------------------------------------------------------
// New Year theme for the homepage and the About page: fireworks, their ribbons and paper bits
// drifting down, plus a New Year logo and greeting in the header. It takes over from the Christmas theme (snowfall.js) on December 31.
//
// Project pages only get the ribbons and paper, so nothing distracts from the game or tool:
//   <script src="../../assets/js/new_year.js" data-ribbons-only></script>
//
// Everything is drawn on one fixed, click-through <canvas> that covers the screen; its
// layer is set by the #new-year-overlay rule in each page's stylesheet: in front of the
// homepage (home_page_style.css), but behind the content of project pages
// (project_page_style.css).
//
// On desktop, some fireworks are big ones that spell out a greeting or show a picture. The
// script tag names the picture and the year that is drawn in it:
//   <script src="assets/js/new_year.js" data-picture="assets/img/theme/NewYear/newyear2027.png" data-picture-year="2027">
//
// A data-base image on the script tag puts a launch base in both bottom corners (desktop only).
// Clicking one fires small rockets that burst anywhere on the page; holding it down first
// makes the explosions bigger.
//
// Visitors can also drag an image file onto the page: a rocket goes up and bursts into that
// image, redrawn in coloured sparks. The file is only read by the browser, never uploaded.
//
// Any element with data-newyear-src, data-newyear-alt or data-newyear-text gets that value in
// place of its normal src, alt or text. If its picture has a year drawn in it, it also needs
// data-newyear-only="2027": in any other year it is skipped and the normal one stays.
// ---------------------------------------------------------------------------
(function () {
    // On for these dates every year, both days included. Dates use the visitor's clock; month
    // is 1-12. The Christmas theme ends the day before the start, see SEASON_END in snowfall.js.
    const NEW_YEAR_START = { month: 12, day: 31 };
    const NEW_YEAR_END = { month: 1, day: 3 };
    // To see it on any other day, open the page on a local server with ?newyear at the end:
    // http://localhost:8000/?newyear. Does nothing on the live site.
    const IS_PREVIEW = ["localhost", "127.0.0.1"].includes(window.location.hostname)
        && new URLSearchParams(window.location.search).has("newyear");

    // No fireworks, and files dropped on the page are left alone (some tools use them).
    const RIBBONS_ONLY = document.currentScript?.hasAttribute("data-ribbons-only") ?? false;

    const MAX_FRAME_TIME = 0.05;                   // s; stops everything jumping after a hidden tab

    // Fireworks: a rocket climbs from a random spot along the bottom and bursts at a random
    // height. Strong colours only, because pale ones vanish on the light page.
    // On desktop they keep to the empty sides next to the page's content; phones have no
    // such space, so there they use the full width.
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
    const SPARK_SIZE = { min: 2, max: 3.4 };       // px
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

    // The two big fireworks: one bursts into a greeting written in sparks, the other into a
    // picture. Each has its own timer and is only ever up once, but both can be up together,
    // on opposite sides. Desktop only, and only in the empty space beside the content: if a
    // window has too little of it, they are left out and just the normal fireworks fly.
    const MESSAGE_IMAGE = document.currentScript?.dataset.picture;
    const MESSAGE_IMAGE_YEAR = document.currentScript?.dataset.pictureYear;
    const MESSAGE_LINES = [
        { text: "Happy", color: "#e8262d" },
        { text: "New", color: "#ff8a00" },
        { text: "Year", color: "#1f6fe5" }
    ];
    const MESSAGE_FONT = "'Arial Black', 'Arial', sans-serif";      // thick letters hold more sparks
    const MESSAGE_FIRST_WAIT = { min: 1.5, max: 5 };   // seconds after the page loads
    const MESSAGE_WAIT = { min: 3, max: 7 };       // seconds between one fading and its next launch
    const MESSAGE_RETRY = 1;                       // seconds until the next try if there was no room
    const MESSAGE_SIDE_MIN = 140;                  // px of empty space a side needs
    const MESSAGE_SHARE = 0.86;                    // how much of that space the message fills...
    const MESSAGE_WIDTH_MAX = 380;                 // ...up to this many px
    const MENU_BUTTON = "#header a[href='#menu']";
    const MESSAGE_MARGIN = 24;                     // px kept free above and below it
    const MESSAGE_DOTS_ACROSS = 64;                // sparks in the width of the greeting; more = sharper
    const MESSAGE_FORM_TIME = 0.8;                 // seconds to fly from the burst into shape
    const MESSAGE_STAY = 3.5;                      // seconds it can be read
    const MESSAGE_FADE = 1.4;                      // seconds to rain down and vanish
    const MESSAGE_FALL = 90;                       // px per second, per second, while it fades
    const MESSAGE_ROCKET_SIZE = 7;                 // px thick; a normal rocket is ROCKET_SIZE
    const ROCKET_SIZE = 4;

    // Small explosions popping all around the greeting and the picture while they are up.
    const POP_ROOM = 0.13;                         // share of the message's size kept free for them on each side
    const POP_EVERY = { min: 0.1, max: 0.2 };      // seconds between two
    const POP_RADIUS = { min: 0.12, max: 0.19 };   // share of the message's width...
    const POP_RADIUS_MIN = 16;                     // ...but at least this many px
    const POP_SPARKS = 24;
    const POP_SPARK_SIZE = { min: 1.8, max: 2.8 }; // px
    const POP_LIFE = { min: 0.6, max: 1 };         // seconds
    const POP_TURN = 2.4;                          // radians round the message from one to the next, so
                                                   // they jump about but cover every side evenly

    // The launch bases in the bottom corners. Clicking one makes it bounce exactly like the
    // Christmas tree does (see snowfall.js): height and width are two springs of slightly
    // different speed, which is what makes it look soft.
    const BASE_IMAGE = document.currentScript?.dataset.base;
    const BASE_HEIGHT = 90;                        // px
    const BASE_MARGIN = 12;                        // px from the edge of the screen
    const BASE_MOUTH = 0.64;                       // height of the barrel's opening, as a share of the image
    const BASE_BOUNCE_HEIGHT = 5;                  // bounces per second
    const BASE_BOUNCE_WIDTH = 4.2;
    const BASE_BOUNCE_FORCE = 8;                   // how hard a click squeezes it
    const BASE_SHRINK = 0.5;                       // share of the squeeze that shows; lower = shrinks less
    const BASE_BOUNCE_FADE = 14;                   // higher = settles sooner
    const BASE_BOUNCE_LIMIT = 0.25;                // largest change in size, however fast the clicks
    const BASE_BOUNCE_STEP = 1 / 240;              // seconds; small steps keep the springs steady

    // Holding a base down charges it: it swells up, trembles and bounces once a second. The
    // explosions get as many times bigger as the seconds it was held, up to the maximum.
    const CHARGE_MAX = 5;                          // seconds, and also how many times bigger
    const CHARGE_SWELL = 0.25;                     // how much bigger the base itself gets at full charge
    const CHARGE_TREMBLE = 1.5;                    // px to either side at full charge
    const CHARGE_PULSE = 0.5;                      // the bounce each second, as a share of a click's

    // The small rockets it fires. They fly in an arc and may burst over the page's content.
    const SHOTS_PER_CLICK = { min: 2, max: 4 };
    const SHOT_LIMIT = 60;                         // rockets in the air at once, however fast the clicks
    const SHOT_DELAY = 0.12;                       // seconds between the shots of one click
    const SHOT_OWN_SIDE = 0.8;                     // chance to burst over the base's own half of the page
    // Where in that half they burst: from the edge of the screen (0) to its middle (0.5)...
    const SHOT_ACROSS = { min: 0.05, max: 0.5 };
    const SHOT_HEIGHT = { min: 0.3, max: 0.92 };   // ...and how high up (0 = bottom, 1 = top)
    const SHOT_SPEED = { min: 520, max: 760 };     // px per second on average
    const SHOT_TIME_MIN = 0.6;                     // seconds; keeps the short flights visible
    const SHOT_SIZE = 3;                           // px thick
    const SHOT_RADIUS = { min: 45, max: 80 };      // px
    const SHOT_SPARKS = 36;
    const SHOT_SPARK_SIZE = { min: 1.6, max: 2.6 };    // px
    const SHOT_LIFE = { min: 0.7, max: 1.2 };      // seconds
    const SHOT_SHED = 1;                           // pieces of paper one leaves behind

    // Images dropped on the page by the visitor.
    const DROP_DOTS = 4000;                        // most sparks one image gets; more = sharper but heavier
    const DROP_DOT_GAP_MIN = 3;                    // px between two sparks, so small images stay dotted too
    const DROP_STAY = 6;                           // seconds it can be looked at
    const DROP_LOAD_SIZE = 480;                    // px; the longest side an image is shrunk to when it is read
    const DROP_FILTER = "saturate(1.25) contrast(1.1)";    // makes up for the page shining through the gaps
    const DROP_HINT = "Drop an image to launch it as a firework";
    const DROP_ERROR = "That file can't be shown, try an image";
    const DROP_ERROR_TIME = 2500;                  // ms the error stays up

    // Ribbons and scraps of paper drifting down all over the screen, like the snow does at
    // Christmas. See-through, so they stay in the background. Every burst sheds a few more.
    const AREA_PER_PIECE = 15000;                  // one piece per this many px² of screen
    const MIN_PIECES = 24;
    const MAX_PIECES = 110;
    const RIBBON_SHARE = 0.4;                      // the rest are scraps of paper
    const PIECE_ALPHA = { min: 0.3, max: 0.6 };
    const PIECE_SPEED = { min: 24, max: 70 };      // px per second
    const PIECE_FADE_IN = 0.8;                     // seconds; for the ones a burst sheds
    const SHED_PER_BURST = 5;
    const RIBBON_POINTS = 10;                      // more = smoother curls
    const RIBBON_CURLS = 1.5;                      // waves along one ribbon

    // The glow of an explosion.
    const FLASH_TIME = 0.35;                       // seconds
    const FLASH_COLORS = [                         // [distance from the centre (0-1), colour]
        [0, "rgba(255, 250, 225, 0.95)"],
        [0.35, "rgba(255, 205, 95, 0.75)"],
        [0.7, "rgba(255, 140, 60, 0.3)"],
        [1, "rgba(255, 140, 60, 0)"]
    ];

    const random = (min, max) => min + Math.random() * (max - min);
    const pickRandom = list => list[Math.floor(Math.random() * list.length)];

    // The period wraps around New Year: after the start OR before the end.
    function isNewYear(date) {
        const toNumber = ({ month, day }) => month * 100 + day;
        const today = toNumber({ month: date.getMonth() + 1, day: date.getDate() });
        return today >= toNumber(NEW_YEAR_START) || today <= toNumber(NEW_YEAR_END);
    }

    // The year being celebrated: on December 31 that is already the next one.
    function getNewYear(date) {
        return String(date.getFullYear() + (date.getMonth() === 11 ? 1 : 0));
    }

    // Pictures with a year drawn in them are only right in that year.
    function isRightYear(pictureYear, date) {
        return !pictureYear || pictureYear === getNewYear(date);
    }

    // The greeting as a cloud of sparks: writes it on a hidden canvas and puts a spark on
    // every few pixels that got painted. Positions are measured from the greeting's centre.
    function createMessageDots(messageWidth) {
        const sheet = document.createElement("canvas");
        const ctx = sheet.getContext("2d");
        ctx.font = `900 100px ${MESSAGE_FONT}`;
        const widest = Math.max(...MESSAGE_LINES.map(({ text }) => ctx.measureText(text).width));
        const fontSize = 100 * messageWidth / widest;
        const lineHeight = fontSize * 0.95;
        sheet.width = Math.ceil(messageWidth);
        sheet.height = Math.ceil(lineHeight * MESSAGE_LINES.length);

        ctx.font = `900 ${fontSize}px ${MESSAGE_FONT}`;     // resizing a canvas resets it
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        MESSAGE_LINES.forEach(({ text }, i) => ctx.fillText(text, sheet.width / 2, lineHeight * (i + 0.5)));

        const { data } = ctx.getImageData(0, 0, sheet.width, sheet.height);
        const gap = messageWidth / MESSAGE_DOTS_ACROSS;
        const dots = [];
        for (let y = gap / 2; y < sheet.height; y += gap) {
            const { color } = MESSAGE_LINES[Math.min(MESSAGE_LINES.length - 1, Math.floor(y / lineHeight))];
            for (let x = gap / 2; x < sheet.width; x += gap) {
                const alpha = data[(Math.floor(y) * sheet.width + Math.floor(x)) * 4 + 3];
                if (alpha < 128) continue;
                dots.push(createDot(x - sheet.width / 2, y - sheet.height / 2, color, gap * random(0.36, 0.5)));
            }
        }
        return { dots, twinkle: 0.4, width: messageWidth, height: sheet.height };
    }

    function createDot(x, y, color, radius) {
        return {
            x,
            y,
            color,
            radius,
            twinkleSpeed: random(5, 10),
            twinklePhase: random(0, Math.PI * 2),
            fall: random(0.4, 1.6)                          // some drop faster than others
        };
    }

    // Any picture as a cloud of sparks: shrinks it until one pixel is left per spark, then
    // gives every spark the colour of its pixel. See-through parts get none.
    function createImageDots(source, boxWidth, boxHeight) {
        const scale = Math.min(boxWidth / source.width, boxHeight / source.height);
        const imageWidth = source.width * scale;
        const imageHeight = source.height * scale;
        const gap = Math.max(DROP_DOT_GAP_MIN, Math.sqrt(imageWidth * imageHeight / DROP_DOTS));

        const sheet = document.createElement("canvas");
        sheet.width = Math.max(1, Math.round(imageWidth / gap));
        sheet.height = Math.max(1, Math.round(imageHeight / gap));
        const ctx = sheet.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.filter = DROP_FILTER;                           // browsers without it just skip this
        ctx.drawImage(source, 0, 0, sheet.width, sheet.height);

        const { data } = ctx.getImageData(0, 0, sheet.width, sheet.height);
        const dots = [];
        for (let row = 0; row < sheet.height; row++) {
            for (let column = 0; column < sheet.width; column++) {
                const [red, green, blue, alpha] = data.subarray((row * sheet.width + column) * 4);
                if (alpha < 128) continue;
                dots.push(createDot(
                    (column + 0.5 - sheet.width / 2) * gap,
                    (row + 0.5 - sheet.height / 2) * gap,
                    `rgb(${red}, ${green}, ${blue})`,
                    gap * random(0.44, 0.5)));
            }
        }
        return { dots, twinkle: 0.15, width: imageWidth, height: imageHeight };     // calmer, so details stay clear
    }

    // Reads an image file into a canvas of a handy size. Fails if the browser can't show it.
    async function readImage(file) {
        const url = URL.createObjectURL(file);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            // Some SVGs have no size of their own.
            const fullWidth = image.naturalWidth || DROP_LOAD_SIZE;
            const fullHeight = image.naturalHeight || DROP_LOAD_SIZE;
            const scale = Math.min(1, DROP_LOAD_SIZE / Math.max(fullWidth, fullHeight));
            const sheet = document.createElement("canvas");
            sheet.width = Math.max(1, Math.round(fullWidth * scale));
            sheet.height = Math.max(1, Math.round(fullHeight * scale));
            const ctx = sheet.getContext("2d");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(image, 0, 0, sheet.width, sheet.height);
            return sheet;
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function startFireworks(today) {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.id = "new-year-overlay";
        canvas.setAttribute("aria-hidden", "true");
        document.body.appendChild(canvas);

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        // "Desktop" means a mouse or trackpad, so a narrow window on a computer counts too.
        const desktop = window.matchMedia("(hover: hover) and (pointer: fine)");

        let width = 0;
        let height = 0;
        let lastTime = null;
        let rockets = [];
        let sparks = [];
        let flashes = [];
        let pieces = [];                   // falling ribbons and paper
        let nextRocketIn = random(ROCKET_WAIT.min, ROCKET_WAIT.max);
        // The two big fireworks. "shown" is the one in the air, from its launch until it has faded.
        // Images dropped by the visitor join this list while they are up.
        let messages = [{ isPicture: false }, { isPicture: true }].map(kind => ({
            ...kind,
            stay: MESSAGE_STAY,
            shown: null,
            nextIn: random(MESSAGE_FIRST_WAIT.min, MESSAGE_FIRST_WAIT.max)
        }));
        const droppedImages = [];          // waiting for a free side
        const messageImage = new Image();
        if (desktop.matches && MESSAGE_IMAGE && isRightYear(MESSAGE_IMAGE_YEAR, today)) {
            messageImage.src = MESSAGE_IMAGE;
        }

        // The two launch bases. They only exist once their image has loaded.
        let bases = [];
        const baseImage = new Image();
        baseImage.addEventListener("load", () => { bases = [true, false].map(createBase); });
        if (BASE_IMAGE && desktop.matches) baseImage.src = BASE_IMAGE;

        function resize() {
            const newWidth = canvas.clientWidth;
            const newHeight = canvas.clientHeight;
            if (!newWidth || !newHeight) return;

            const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(newWidth * pixelRatio);
            canvas.height = Math.round(newHeight * pixelRatio);
            ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            ctx.imageSmoothingQuality = "high";     // keeps the shrunken picture crisp
            // Keep the falling pieces spread across the new size.
            pieces.forEach(piece => {
                piece.x *= newWidth / width;
                piece.y *= newHeight / height;
            });
            width = newWidth;
            height = newHeight;
            fillPieces();
            cancelMessages();                       // their place beside the content has moved
        }

        // depth 0 = far away (small, slow, faint), 1 = close (big, fast, clear)
        function createPiece() {
            const depth = Math.random();
            const isRibbon = Math.random() < RIBBON_SHARE;
            const share = ({ min, max }) => min + (max - min) * depth;
            return {
                isRibbon,
                length: isRibbon ? 16 + depth * 14 : 5 + depth * 4,
                thickness: isRibbon ? 1.6 + depth : 3 + depth * 2.5,
                color: pickRandom(pickRandom(FIREWORK_COLORS)),
                alpha: share(PIECE_ALPHA),
                speed: share(PIECE_SPEED) * random(0.85, 1.15),
                x: Math.random() * width,
                y: Math.random() * height,
                swayWidth: random(10, 34),
                swaySpeed: random(0.4, 1.1),
                angle: random(0, Math.PI * 2),
                spin: random(-0.6, 0.6),            // radians per second
                tumbleSpeed: random(1.2, 3),        // how fast it flips over (paper) or ripples (ribbon)
                phase: random(0, Math.PI * 2),
                age: PIECE_FADE_IN,
                isShed: false
            };
        }

        // Keeps the number of drifting pieces in step with the size of the screen.
        function fillPieces() {
            const wanted = Math.round(width * height / AREA_PER_PIECE);
            const count = Math.min(MAX_PIECES, Math.max(MIN_PIECES, wanted));
            pieces = pieces.filter(piece => !piece.isShed).slice(0, count);
            while (pieces.length < count) pieces.push(createPiece());
        }

        // The leftovers of a burst, in its colours. They fall once, then they are gone.
        function shedPieces({ x, y, radius, colors }, count) {
            for (let i = 0; i < count; i++) {
                pieces.push({
                    ...createPiece(),
                    x: x + random(-0.7, 0.7) * radius,
                    y: y + random(-0.5, 0.7) * radius,
                    color: pickRandom(colors),
                    age: 0,
                    isShed: true
                });
            }
        }

        // A wavy strip that ripples along its length.
        function drawRibbon({ length, thickness, tumbleSpeed, phase }, seconds) {
            ctx.lineWidth = thickness;
            ctx.beginPath();
            for (let i = 0; i <= RIBBON_POINTS; i++) {
                const along = i / RIBBON_POINTS;
                const wave = Math.sin(along * RIBBON_CURLS * Math.PI * 2 + seconds * tumbleSpeed + phase);
                ctx.lineTo(wave * length * 0.14, (along - 0.5) * length);
            }
            ctx.stroke();
        }

        // A flat scrap that looks thinner while it turns its edge to the visitor.
        function drawScrap({ length, thickness, tumbleSpeed, phase }, seconds) {
            const visible = thickness * (0.25 + 0.75 * Math.abs(Math.cos(seconds * tumbleSpeed + phase)));
            ctx.fillRect(-length / 2, -visible / 2, length, visible);
        }

        // Reduced motion: fewer and slower pieces that fall straight down without turning.
        function updatePieces(elapsed, time, isCalm) {
            const seconds = isCalm ? 0 : time;
            pieces = pieces.filter(piece => {
                piece.age += elapsed;
                piece.y += piece.speed * (isCalm ? 0.5 : 1) * elapsed;
                if (!isCalm) piece.angle += piece.spin * elapsed;
                if (piece.y < height + piece.length) return true;
                if (piece.isShed) return false;
                Object.assign(piece, createPiece());        // back above the top, as a new one
                piece.y = -piece.length - random(0, height * 0.15);
                return true;
            });

            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            pieces.slice(0, isCalm ? Math.ceil(pieces.length / 2) : pieces.length).forEach(piece => {
                const sway = isCalm ? 0 : Math.sin(seconds * piece.swaySpeed + piece.phase) * piece.swayWidth;
                ctx.save();
                ctx.globalAlpha = piece.alpha * Math.min(1, piece.age / PIECE_FADE_IN);
                ctx.fillStyle = piece.color;
                ctx.strokeStyle = piece.color;
                ctx.translate(piece.x + sway, piece.y);
                ctx.rotate(piece.angle);
                if (piece.isRibbon) drawRibbon(piece, seconds);
                else drawScrap(piece, seconds);
                ctx.restore();
            });
            ctx.restore();
        }

        // Width of the empty space on each side of the content.
        function getSideSpace() {
            const content = document.querySelector(SIDE_CONTENT);
            return content
                ? content.getBoundingClientRect().left + parseFloat(getComputedStyle(content).paddingLeft)
                : 0;
        }

        // A narrow window has hardly any empty space, so the normal fireworks then hug the
        // edges of the screen instead.
        function getSideWidth() {
            return Math.max(getSideSpace(), width * SIDE_MIN);
        }

        function isSideFree(isLeft) {
            return !messages.some(({ shown }) => shown && shown.isLeft === isLeft);
        }

        // Where a rocket may fly: [left, right] for its path, and how big its burst may get.
        // Null while a big firework is up on both sides: nothing should burst over those.
        function getRocketZone() {
            const share = random(BURST_RADIUS.min, BURST_RADIUS.max);
            const radius = Math.max(BURST_RADIUS_MIN, Math.min(width, height) * share);
            if (!desktop.matches) return { left: width * 0.08, right: width * 0.92, radius };

            const side = getSideWidth();
            const fitting = Math.min(radius, side * SIDE_BURST);    // the whole burst stays beside the content
            const freeSides = [true, false].filter(isSideFree);
            if (!freeSides.length) return null;
            const isLeft = pickRandom(freeSides);
            return isLeft
                ? { left: fitting, right: side - fitting, radius: fitting }
                : { left: width - side + fitting, right: width - fitting, radius: fitting };
        }

        function addRocket({ startX, startY = height, endX, burstY, radius, size = ROCKET_SIZE, message = null }) {
            rockets.push({
                startX,
                startY,
                endX,
                burstY,
                radius,
                size,
                message,                            // the big firework it carries, if any
                isShot: false,                      // fired from a launch base...
                power: 1,                           // ...and how many times bigger its explosion is
                delay: 0,                           // seconds until it leaves
                x: startX,
                y: startY,
                climbed: 0,                         // 0-1
                duration: (startY - burstY) / random(ROCKET_SPEED.min, ROCKET_SPEED.max),
                nextEmberIn: 0,
                colors: pickRandom(FIREWORK_COLORS)
            });
            return rockets[rockets.length - 1];
        }

        function launchRocket() {
            const zone = getRocketZone();
            if (!zone) return;
            const { left, right, radius } = zone;
            const startX = random(left, right);
            const endX = startX + random(-ROCKET_DRIFT, ROCKET_DRIFT);
            addRocket({
                startX,
                endX: Math.max(left, Math.min(right, endX)),
                burstY: height * (1 - random(BURST_HEIGHT.min, BURST_HEIGHT.max)),
                radius
            });
        }

        // The free area for a message on one side: above the launch base, and on the right it
        // starts below the Menu button.
        // Null if it is too small there.
        function getMessageArea(isLeft) {
            const space = getSideSpace();
            const menuBottom = document.querySelector(MENU_BUTTON)?.getBoundingClientRect().bottom ?? 0;
            const top = (isLeft ? 0 : menuBottom) + MESSAGE_MARGIN;
            const bottom = height - (bases.length ? BASE_HEIGHT : 0) - MESSAGE_MARGIN;
            if (!desktop.matches || space < MESSAGE_SIDE_MIN || bottom - top < MESSAGE_SIDE_MIN) return null;
            return { isLeft, x: isLeft ? space / 2 : width - space / 2, space, top, bottom };
        }

        // Sends up a big firework, if a side is free for it. Everything about it is settled
        // here; it stays invisible (no age yet) until its rocket bursts.
        function launchMessage(message) {
            const areas = [true, false].filter(isSideFree).map(getMessageArea).filter(Boolean);
            const isReady = !message.isPicture || messageImage.naturalWidth > 0;    // no picture: wrong year, or still loading
            if (!areas.length || !isReady) {
                message.nextIn = MESSAGE_RETRY;
                return;
            }
            sendUp(message, pickRandom(areas));
        }

        // What the rocket will burst into, at most "size" px wide and tall.
        function createShape(message, size) {
            if (message.source) return createImageDots(message.source, size, size);
            if (!message.isPicture) return createMessageDots(size);
            return { width: size, height: size * messageImage.naturalHeight / messageImage.naturalWidth };
        }

        function sendUp(message, { isLeft, x, space, top, bottom }) {
            // The greeting is about as tall as it is wide, so it has to fit both ways.
            const size = Math.min(MESSAGE_WIDTH_MAX, space * MESSAGE_SHARE, bottom - top);
            const popRoom = message.source ? 0 : size * POP_ROOM;       // dropped images have no pops
            // The greeting gives up less width: its letters need it, and only its top line is that wide.
            const sideRoom = message.isPicture ? popRoom : popRoom / 2;
            const shape = createShape(message, size - sideRoom * 2);

            const highest = top + popRoom + shape.height / 2;
            const lowest = Math.max(highest, bottom - popRoom - shape.height / 2);
            const y = random(highest, (highest + lowest) / 2);      // upper half of the free area
            message.shown = {
                ...shape, isLeft, space, x, y,
                age: null,
                nextPopIn: MESSAGE_FORM_TIME / 2,           // dropped images don't use these two
                popAngle: random(0, Math.PI * 2)
            };
            addRocket({
                startX: x + random(-0.2, 0.2) * space,
                endX: x,
                burstY: y,
                radius: Math.max(shape.width, shape.height) / 2,
                size: MESSAGE_ROCKET_SIZE,
                message
            });
        }

        // Where the next dropped image goes. The visitor is waiting for it, so if both sides are
        // taken, the greeting or the 2027 picture makes way. Null if two dropped images are up:
        // then it is the next one's turn when one of those has faded.
        function getDropArea() {
            const areas = [true, false].map(getMessageArea).filter(Boolean);
            if (!areas.length) return isSideFree(null) ? getCentreArea() : null;

            const free = areas.filter(({ isLeft }) => isSideFree(isLeft));
            if (free.length) return pickRandom(free);
            const hasDroppedImage = ({ isLeft }) => messages.some(({ source, shown }) => source && shown?.isLeft === isLeft);
            const area = areas.find(candidate => !hasDroppedImage(candidate));
            if (area) messages.filter(({ shown }) => shown?.isLeft === area.isLeft).forEach(dismiss);
            return area ?? null;
        }

        // Windows without empty sides show dropped images in the middle instead.
        function getCentreArea() {
            return { isLeft: null, x: width / 2, space: width, top: MESSAGE_MARGIN, bottom: height - MESSAGE_MARGIN };
        }

        // Ends a big firework early: it fades at once, or never bursts if it is still climbing.
        function dismiss(message) {
            if (message.shown.age === null) {
                rockets = rockets.filter(rocket => rocket.message !== message);
                message.shown = null;
                message.nextIn = random(MESSAGE_WAIT.min, MESSAGE_WAIT.max);
            } else {
                message.shown.age = Math.max(message.shown.age, MESSAGE_FORM_TIME + message.stay);
            }
        }

        function launchDroppedImage() {
            if (!droppedImages.length) return;
            const area = getDropArea();
            if (!area) return;
            const message = { source: droppedImages.shift(), stay: DROP_STAY, shown: null };
            messages.push(message);
            sendUp(message, area);
        }

        function cancelMessages() {
            messages = messages.filter(({ source }) => !source);
            messages.forEach(message => { message.shown = null; });
            rockets = rockets.filter(rocket => !rocket.message);
        }

        // A bright flash (it grows to about the width of the message, see drawFlashes) and a
        // double helping of sparks, then the message takes shape.
        function burstMessage(rocket) {
            flashes.push({ x: rocket.x, y: rocket.y, size: rocket.radius * 0.7, age: 0 });
            burstRocket(rocket);
            burstRocket({ ...rocket, colors: ["#ffb300", "#ff8a00"] });
            rocket.message.shown.age = 0;
        }

        function drawMessagePicture({ x, y, width: fullWidth, height: fullHeight, age }, falling) {
            // Pops out slightly too big, then settles.
            const left = 1 - Math.min(1, age / MESSAGE_FORM_TIME);
            const scale = 1 - left ** 3 + Math.sin(left * Math.PI) * 0.18;
            ctx.globalAlpha = 1 - falling / MESSAGE_FADE;
            ctx.drawImage(messageImage,
                x - fullWidth * scale / 2,
                y - fullHeight * scale / 2 + MESSAGE_FALL * falling ** 2 / 2,
                fullWidth * scale, fullHeight * scale);
        }

        function drawMessageDots({ x, y, dots, twinkle, age }, falling) {
            const spread = 1 - (1 - Math.min(1, age / MESSAGE_FORM_TIME)) ** 3;     // fast burst, soft stop
            dots.forEach(dot => {
                const glow = 1 - twinkle * (0.5 + 0.5 * Math.sin(age * dot.twinkleSpeed + dot.twinklePhase));
                ctx.globalAlpha = Math.max(0, 1 - falling / MESSAGE_FADE * Math.max(1, dot.fall)) * glow;
                ctx.fillStyle = dot.color;
                ctx.beginPath();
                ctx.arc(x + dot.x * spread, y + dot.y * spread + MESSAGE_FALL * dot.fall * falling ** 2 / 2,
                    dot.radius, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        // One small explosion after another on an oval around the message.
        function updatePops(shown, elapsed) {
            shown.nextPopIn -= elapsed;
            if (shown.nextPopIn > 0) return;
            shown.nextPopIn = random(POP_EVERY.min, POP_EVERY.max);
            shown.popAngle += POP_TURN + random(-0.4, 0.4);

            const radius = Math.max(POP_RADIUS_MIN, shown.width * random(POP_RADIUS.min, POP_RADIUS.max));
            const reachX = Math.min(shown.width / 2 + radius * 0.6, shown.space / 2 - radius);      // stays beside the content
            const reachY = shown.height / 2 + radius * 0.6;
            const x = shown.x + Math.cos(shown.popAngle) * reachX;
            const y = shown.y + Math.sin(shown.popAngle) * reachY;
            flashes.push({ x, y, size: radius * 0.6, age: 0 });
            addBurst({
                x, y, radius,
                colors: pickRandom(FIREWORK_COLORS),
                count: POP_SPARKS,
                sparkSize: POP_SPARK_SIZE,
                life: POP_LIFE
            });
        }

        function updateMessage(message, elapsed) {
            const { shown, isPicture } = message;
            if (!shown) {
                message.nextIn -= elapsed;
                if (message.nextIn <= 0) launchMessage(message);
                return;
            }
            if (shown.age === null) return;                 // its rocket is still climbing

            shown.age += elapsed;
            const falling = Math.max(0, shown.age - MESSAGE_FORM_TIME - message.stay);      // seconds
            if (falling >= MESSAGE_FADE) {
                message.shown = null;
                message.nextIn = random(MESSAGE_WAIT.min, MESSAGE_WAIT.max);
                if (message.source) messages = messages.filter(other => other !== message);     // shown once
                return;
            }
            if (!message.source && !falling) updatePops(shown, elapsed);
            ctx.save();
            if (isPicture) drawMessagePicture(shown, falling);
            else drawMessageDots(shown, falling);
            ctx.restore();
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
            addBurst({ x, y, radius, colors, count, sparkSize: SPARK_SIZE, life: SPARK_LIFE });
        }

        function addBurst({ x, y, radius, colors, count, sparkSize, life }) {
            for (let i = 0; i < count; i++) {
                const direction = (i + Math.random()) / count * Math.PI * 2;
                // Most sparks fly to the rim and some stay behind, so the ball looks filled.
                const reach = radius * (i % 3 ? random(0.65, 1) : random(0.15, 0.6));
                sparks.push({
                    x,
                    y,
                    speedX: Math.cos(direction) * reach * SPARK_DRAG,
                    speedY: Math.sin(direction) * reach * SPARK_DRAG,
                    size: random(sparkSize.min, sparkSize.max),
                    color: colors[i % 3 ? 0 : 1],
                    age: 0,
                    life: random(life.min, life.max)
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
                rocket.delay -= elapsed;
                if (rocket.delay > 0) return true;
                rocket.climbed = Math.min(1, rocket.climbed + elapsed / rocket.duration);
                const eased = 1 - (1 - rocket.climbed) ** 2;            // fast start, slow near the top
                // Steady sideways but slowing down upwards makes an arc; the others go straight up.
                rocket.x = rocket.startX + (rocket.endX - rocket.startX) * (rocket.isShot ? rocket.climbed : eased);
                rocket.y = rocket.startY + (rocket.burstY - rocket.startY) * eased;
                if (rocket.climbed === 1) {
                    shedPieces(rocket, rocket.isShot ? Math.round(SHOT_SHED * rocket.power) : SHED_PER_BURST);
                    if (rocket.message) burstMessage(rocket);
                    else if (rocket.isShot) burstShot(rocket);
                    else burstRocket(rocket);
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

        // The tail points back along the way it came.
        function drawRocket({ x, y, startX, startY, endX, burstY, climbed, size, colors, isShot }) {
            const across = isShot ? endX - startX : 0;
            const up = (burstY - startY) * 2 * (1 - climbed);
            const length = Math.hypot(across, up) || 1;
            const speed = isShot ? 110 : 130;
            const [speedX, speedY] = isShot ? [across / length * speed, up / length * speed] : [0, -speed];
            drawStreak(x, y, speedX, speedY, size, colors[0], 1);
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

        // The warm glow at the heart of an explosion: it grows and fades quickly.
        function drawFlashes(elapsed) {
            flashes = flashes.filter(flash => (flash.age += elapsed) < FLASH_TIME);
            flashes.forEach(({ x, y, size, age }) => {
                const progress = age / FLASH_TIME;
                const radius = size * (1 + progress * 1.8) / 2;
                const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
                FLASH_COLORS.forEach(([stop, color]) => gradient.addColorStop(stop, color));
                ctx.save();
                ctx.globalAlpha = 1 - progress;
                ctx.fillStyle = gradient;
                ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
                ctx.restore();
            });
        }

        function updateFireworks(elapsed) {
            updateRockets(elapsed);
            const slowDown = Math.exp(-SPARK_DRAG * elapsed);
            sparks = sparks.filter(spark => (spark.age += elapsed) < spark.life);

            ctx.save();
            ctx.lineCap = "round";
            rockets.filter(({ delay }) => delay <= 0).forEach(drawRocket);
            sparks.forEach(spark => {
                spark.speedX *= slowDown;
                spark.speedY = spark.speedY * slowDown + SPARK_GRAVITY * elapsed;
                spark.x += spark.speedX * elapsed;
                spark.y += spark.speedY * elapsed;
                const alpha = Math.min(1, (1 - spark.age / spark.life) * 2);    // fades in its second half
                drawStreak(spark.x, spark.y, spark.speedX, spark.speedY, spark.size, spark.color, alpha);
            });
            ctx.restore();
            launchDroppedImage();
            messages.forEach(message => updateMessage(message, elapsed));   // on top of the sparks, so they stay readable
            drawFlashes(elapsed);
        }

        // The canvas lets every click through to the page, so each base gets an invisible element
        // of its own to catch them. Its shape is in home_page_style.css.
        function createBase(isLeft) {
            const base = {
                isLeft,
                heldFor: null,                      // seconds it has been held down, null when it isn't
                width: BASE_HEIGHT * baseImage.naturalWidth / baseImage.naturalHeight,
                springs: {
                    height: { stretch: 0, speed: 0, rate: BASE_BOUNCE_HEIGHT },
                    width: { stretch: 0, speed: 0, rate: BASE_BOUNCE_WIDTH }
                }
            };
            const clickArea = document.createElement("div");
            clickArea.className = `launch-base-click-area ${isLeft ? "is-left" : "is-right"}`;
            clickArea.setAttribute("aria-hidden", "true");      // just for fun, nothing to announce
            clickArea.style.width = `${base.width}px`;
            clickArea.style.height = `${BASE_HEIGHT}px`;
            clickArea.style[isLeft ? "left" : "right"] = `${BASE_MARGIN}px`;
            clickArea.addEventListener("pointerdown", event => {
                if (event.button !== 0) return;
                clickArea.setPointerCapture(event.pointerId);   // so letting go elsewhere counts too
                pressBase(base);
            });
            clickArea.addEventListener("pointerup", () => releaseBase(base));
            clickArea.addEventListener("pointercancel", () => { base.heldFor = null; });
            document.body.appendChild(clickArea);
            return base;
        }

        function getBaseX({ isLeft, width: baseWidth }) {
            const fromEdge = BASE_MARGIN + baseWidth / 2;
            return isLeft ? fromEdge : width - fromEdge;
        }

        function bounceBase({ springs }, force) {
            Object.values(springs).forEach(spring => { spring.speed = -force; });
        }

        function pressBase(base) {
            base.heldFor = 0;
            bounceBase(base, BASE_BOUNCE_FORCE);
        }

        // 0 = not held, 1 = fully charged
        function getCharge({ heldFor }) {
            return Math.min(1, (heldFor ?? 0) / CHARGE_MAX);
        }

        function updateCharge(base, elapsed) {
            if (base.heldFor === null) return;
            const before = Math.floor(base.heldFor);
            base.heldFor += elapsed;
            if (Math.floor(base.heldFor) > before) bounceBase(base, BASE_BOUNCE_FORCE * CHARGE_PULSE);
        }

        function releaseBase(base) {
            if (base.heldFor === null) return;
            const power = Math.max(1, Math.min(CHARGE_MAX, base.heldFor));
            const swell = getCharge(base) * CHARGE_SWELL;
            base.heldFor = null;
            // The springs take over the swelling, so it snaps back to size with a wobble.
            Object.values(base.springs).forEach(spring => { spring.stretch += swell; });
            bounceBase(base, BASE_BOUNCE_FORCE);
            fireBase(base, power);
        }

        function fireBase(base, power) {
            const shots = Math.round(random(SHOTS_PER_CLICK.min, SHOTS_PER_CLICK.max));
            const x = getBaseX(base);
            const y = height - BASE_HEIGHT * BASE_MOUTH;
            flashes.push({ x, y, size: BASE_HEIGHT * 0.3 * Math.sqrt(power), age: 0 });
            for (let i = 0; i < shots && rockets.length < SHOT_LIMIT; i++) fireShot(base.isLeft, x, y, i * SHOT_DELAY, power);
        }

        function fireShot(isLeftBase, startX, startY, delay, power) {
            const goesLeft = Math.random() < SHOT_OWN_SIDE ? isLeftBase : !isLeftBase;
            const fromEdge = width * random(SHOT_ACROSS.min, SHOT_ACROSS.max);
            const endX = goesLeft ? fromEdge : width - fromEdge;
            const burstY = Math.min(startY, height * (1 - random(SHOT_HEIGHT.min, SHOT_HEIGHT.max)));
            const distance = Math.hypot(endX - startX, burstY - startY);
            const rocket = addRocket({
                startX,
                startY,
                endX,
                burstY,
                radius: random(SHOT_RADIUS.min, SHOT_RADIUS.max) * power,
                size: SHOT_SIZE + power - 1
            });
            rocket.isShot = true;
            rocket.power = power;
            rocket.delay = delay;
            rocket.duration = Math.max(SHOT_TIME_MIN, distance / random(SHOT_SPEED.min, SHOT_SPEED.max));
        }

        // A bigger explosion also gets more, thicker and longer-lasting sparks, or it would look
        // empty. Its glow grows less than the rest, so it doesn't white out the page.
        function burstShot({ x, y, radius, colors, power }) {
            const scale = ({ min, max }, factor) => ({ min: min * factor, max: max * factor });
            flashes.push({ x, y, size: radius * 0.6 / Math.sqrt(power), age: 0 });
            addBurst({
                x, y, radius, colors,
                count: Math.round(SHOT_SPARKS * power),
                sparkSize: scale(SHOT_SPARK_SIZE, Math.sqrt(power)),
                life: scale(SHOT_LIFE, 1 + (power - 1) * 0.15)
            });
        }

        function updateBaseSprings({ springs }, elapsed) {
            Object.values(springs).forEach(spring => {
                const stiffness = (Math.PI * 2 * spring.rate) ** 2;
                for (let left = elapsed; left > 0; left -= BASE_BOUNCE_STEP) {
                    const step = Math.min(left, BASE_BOUNCE_STEP);
                    spring.speed -= (stiffness * spring.stretch + BASE_BOUNCE_FADE * spring.speed) * step;
                    spring.stretch += spring.speed * step;
                }
                spring.stretch = Math.max(-BASE_BOUNCE_LIMIT, Math.min(BASE_BOUNCE_LIMIT, spring.stretch));
            });
        }

        // Shrinking is toned down, growing is not: the base is small enough already.
        function getBaseScale({ stretch }) {
            return 1 + (stretch < 0 ? stretch * BASE_SHRINK : stretch);
        }

        function drawBases(elapsed) {
            bases.forEach(base => {
                updateCharge(base, elapsed);
                updateBaseSprings(base, elapsed);
                const charge = getCharge(base);
                const swell = charge * CHARGE_SWELL;
                const scaleX = getBaseScale(base.springs.width) + swell;
                const scaleY = getBaseScale(base.springs.height) + swell;
                ctx.save();
                // Scale from its feet, so it never leaves the ground. The left one is mirrored.
                ctx.translate(getBaseX(base) + random(-1, 1) * charge * CHARGE_TREMBLE, height);
                ctx.scale(scaleX * (base.isLeft ? -1 : 1), scaleY);
                ctx.drawImage(baseImage, -base.width / 2, -BASE_HEIGHT, base.width, BASE_HEIGHT);
                ctx.restore();
            });
        }

        // Browsers pause requestAnimationFrame in hidden tabs, so nothing is computed while
        // nobody is looking.
        function animate(time) {
            const elapsed = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, MAX_FRAME_TIME);
            lastTime = time;
            ctx.clearRect(0, 0, width, height);
            const isCalm = reducedMotion.matches;
            updatePieces(elapsed, time / 1000, isCalm);     // furthest back
            // Flashes and bursts are what reduced motion is there to prevent.
            if (!isCalm && !RIBBONS_ONLY) updateFireworks(elapsed);
            drawBases(elapsed);     // in front, so the rockets come out of the barrel
            window.requestAnimationFrame(animate);
        }

        // The box shown while a file is dragged over the page. Also used for the error.
        function createDropHint() {
            const hint = document.createElement("div");
            hint.id = "firework-drop-hint";
            hint.setAttribute("role", "status");
            document.body.appendChild(hint);
            let hideTimer = null;
            return {
                show(text, time) {
                    clearTimeout(hideTimer);
                    hint.textContent = text;
                    hint.classList.add("is-visible");
                    if (time) hideTimer = setTimeout(() => hint.classList.remove("is-visible"), time);
                },
                hide() {
                    clearTimeout(hideTimer);
                    hint.classList.remove("is-visible");
                }
            };
        }

        async function launchFiles(files, hint) {
            const results = await Promise.allSettled(files.map(readImage));
            const images = results.filter(({ status }) => status === "fulfilled").map(({ value }) => value);
            droppedImages.push(...images);
            if (!images.length) hint.show(DROP_ERROR, DROP_ERROR_TIME);
        }

        // Only files are caught: dragging text or links around works as usual. With reduced
        // motion there are no fireworks, so nothing is caught at all.
        function addDropZone() {
            const hint = createDropHint();
            const hasFiles = event => !reducedMotion.matches && event.dataTransfer?.types.includes("Files");
            window.addEventListener("dragover", event => {
                if (!hasFiles(event)) return;
                event.preventDefault();                     // tells the browser that dropping is allowed
                event.dataTransfer.dropEffect = "copy";
                hint.show(DROP_HINT);
            });
            window.addEventListener("dragleave", event => {
                if (!event.relatedTarget) hint.hide();      // left the window, not just one element
            });
            window.addEventListener("drop", event => {
                if (!hasFiles(event)) return;
                event.preventDefault();                     // or the browser would open the file
                hint.hide();
                launchFiles([...event.dataTransfer.files], hint);
            });
        }

        resize();
        if (!RIBBONS_ONLY) addDropZone();
        window.addEventListener("resize", resize);
        window.requestAnimationFrame(animate);
    }

    function dressUpPage(today) {
        document.documentElement.classList.add("new-year");     // for seasonal CSS
        ["src", "alt", "text"].forEach(name => {
            document.querySelectorAll(`[data-newyear-${name}]`).forEach(element => {
                if (!isRightYear(element.dataset.newyearOnly, today)) return;
                const value = element.getAttribute(`data-newyear-${name}`);
                if (name === "text") element.textContent = value;
                else element.setAttribute(name, value);
            });
        });
    }

    const today = new Date();
    // site_themes.js starts it, unless the visitor turned the themes off in the menu.
    window.siteThemes.register({
        name: "new-year",
        isActive: IS_PREVIEW || isNewYear(today),
        start() {
            dressUpPage(today);
            startFireworks(today);
        }
    });
})();
