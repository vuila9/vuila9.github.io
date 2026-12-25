// ---------------------------------------------------------------------------
// Christmas snowfall for the homepage.
// Draws falling snowflakes on one fixed, click-through <canvas> that covers the
// screen (styled by #snow-overlay in home_page_style.css). The flakes live in
// screen coordinates, so scrolling the page never moves, speeds up or resets them.
// ---------------------------------------------------------------------------
(function () {
    // The snow turns itself on for these dates every year (month is 1-12).
    const SEASON_START = { month: 12, day: 1 };
    const SEASON_END = { month: 1, day: 6 };

    const AREA_PER_FLAKE = 13000;      // one flake per this many px² of screen
    const MIN_FLAKES = 28;
    const MAX_FLAKES = 130;
    const CRYSTAL_SHARE = 0.4;         // the rest are plain soft dots
    const SPRITE_SIZE = 64;            // px; flakes are pre-drawn once at this size
    const MAX_FRAME_TIME = 0.05;       // s; stops flakes jumping after a hidden tab

    // The page background is nearly white, so pure white flakes would be invisible:
    // use icy blues that read on both the pale sections and the dark footer.
    const DOT_COLOR = "rgba(165, 206, 238, 1)";
    const DOT_FADE = "rgba(165, 206, 238, 0)";
    const CRYSTAL_COLOR = "rgb(112, 168, 216)";

    const random = (min, max) => min + Math.random() * (max - min);

    // The season wraps around New Year: after the start OR before the end.
    function isSnowSeason(date) {
        const toNumber = ({ month, day }) => month * 100 + day;
        const today = toNumber({ month: date.getMonth() + 1, day: date.getDate() });
        return today >= toNumber(SEASON_START) || today <= toNumber(SEASON_END);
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

    function drawDot(ctx, radius) {
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, DOT_COLOR);
        gradient.addColorStop(0.5, DOT_COLOR);
        gradient.addColorStop(1, DOT_FADE);
        ctx.fillStyle = gradient;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    // Classic six-armed snowflake: each arm has two pairs of small branches.
    function drawCrystal(ctx, radius) {
        const arm = radius * 0.88;
        ctx.strokeStyle = CRYSTAL_COLOR;
        ctx.lineWidth = radius * 0.13;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -arm);
            [0.45, 0.72].forEach(position => {
                const base = -arm * position;
                const branch = arm * 0.24;
                ctx.moveTo(-branch, base - branch);
                ctx.lineTo(0, base);
                ctx.lineTo(branch, base - branch);
            });
            ctx.rotate(Math.PI / 3);
        }
        ctx.stroke();
    }

    function startSnow() {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.id = "snow-overlay";
        canvas.setAttribute("aria-hidden", "true");
        document.body.appendChild(canvas);

        const dotSprite = createSprite(drawDot);
        const crystalSprite = createSprite(drawCrystal);
        // Visitors who ask their system for less motion get a sparser, slower
        // snowfall that drops straight down without swaying or spinning.
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

        let width = 0;
        let height = 0;
        let flakes = [];
        let lastTime = null;

        // depth 0 = far away (small, slow, faint), 1 = close (big, fast, clear)
        function createFlake() {
            const depth = Math.random();
            const isCrystal = Math.random() < CRYSTAL_SHARE;
            return {
                sprite: isCrystal ? crystalSprite : dotSprite,
                size: isCrystal ? 12 + depth * 14 : 5 + depth * 7,
                speed: 28 + depth * 55 + random(0, 18),     // px per second
                alpha: 0.5 + depth * 0.4,
                x: Math.random() * width,
                y: Math.random() * height,
                swayWidth: random(8, 30),
                swaySpeed: random(0.4, 1.1),
                swayPhase: random(0, Math.PI * 2),
                angle: random(0, Math.PI * 2),
                spin: random(-0.7, 0.7)                     // radians per second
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

            // Keep existing flakes spread across the new size.
            flakes.forEach(flake => {
                flake.x *= newWidth / width;
                flake.y *= newHeight / height;
            });
            width = newWidth;
            height = newHeight;

            const wanted = Math.round(width * height / AREA_PER_FLAKE);
            const count = Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, wanted));
            flakes.length = Math.min(flakes.length, count);
            while (flakes.length < count) flakes.push(createFlake());
        }

        function drawFlake(flake, seconds, isCalm) {
            const sway = isCalm ? 0
                : Math.sin(seconds * flake.swaySpeed + flake.swayPhase) * flake.swayWidth;
            ctx.save();
            ctx.globalAlpha = flake.alpha;
            ctx.translate(flake.x + sway, flake.y);
            ctx.rotate(flake.angle);
            ctx.drawImage(flake.sprite, -flake.size / 2, -flake.size / 2, flake.size, flake.size);
            ctx.restore();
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
            for (let i = 0; i < visibleCount; i++) {
                const flake = flakes[i];
                flake.y += flake.speed * speedFactor * elapsed;
                if (!isCalm) flake.angle += flake.spin * elapsed;
                if (flake.y > height + flake.size) respawnAtTop(flake);
                drawFlake(flake, time / 1000, isCalm);
            }
            window.requestAnimationFrame(animate);
        }

        resize();
        window.addEventListener("resize", resize);
        window.requestAnimationFrame(animate);
    }

    if (isSnowSeason(new Date())) startSnow();
})();
