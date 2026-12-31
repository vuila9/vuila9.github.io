// ---------------------------------------------------------------------------
// Scenery - keeps the picture sharp when zoomed in. The layers are painted once, for the normal
// view. As soon as the camera rests on a closer view, the part of every layer that can be seen is
// painted again at that size, in a worker. Until it is ready, the normal picture is shown larger.
// ---------------------------------------------------------------------------
const START_ZOOM = 1.25;                // the normal picture is sharp enough up to here
const WAIT = 0.2;                       // seconds the camera has to rest first
const MARGIN = 0.2;                     // painted around the view too, as a share of it, for moving about
const GOOD_ENOUGH = { min: 0.75, max: 1.3 };    // how far the zoom may change before it is painted again
const REFERENCE_DEPTH = 0.5;

const isInside = (inner, outer) => inner.left >= outer.left && inner.right <= outer.right
    && inner.top >= outer.top && inner.bottom <= outer.bottom;

function grow({ left, right, top, bottom }) {
    const [x, y] = [(right - left) * MARGIN, (bottom - top) * MARGIN];
    return { left: left - x, right: right + x, top: top - y, bottom: bottom + y };
}

// The part of a layer inside a view, or null if there is none.
function getCrop(layer, seen) {
    const left = Math.max(layer.x, seen.left);
    const top = Math.max(layer.y, seen.top);
    const width = Math.min(layer.x + layer.width, seen.right) - left;
    const height = Math.min(layer.y + layer.height, seen.bottom) - top;
    return width > 1 && height > 1 ? { x: left, y: top, width, height } : null;
}

function forget(layer) {
    layer.sharp?.image.close();
    layer.sharp?.glow.close();
    layer.sharp = null;
}

// The slow part of painting is working out the rocks. The page has already done that for the normal
// picture and doesn't need them any more, so they are handed over to the worker.
async function handOverRocks(worker, layers) {
    const moved = [];
    const rocks = [];
    for (const layer of layers) {
        rocks.push(await Promise.all(layer.rocks.map(async rock => {
            if (rock === "empty") return rock;
            const texture = await createImageBitmap(rock.texture);
            moved.push(texture, rock.data.buffer, rock.dome.buffer);
            return { ...rock, texture };
        })));
        layer.rocks = null;
    }
    worker.postMessage({ rocks }, moved);
}

// paintScale: the size the normal picture was painted at.
export function createSharpener(layers, paintScale) {
    let worker = null;
    let isReady = false;
    let id = 0;
    let wanted = null;                  // what was asked for last: { area, scale }
    let restedFor = 0;

    try {
        worker = new Worker(new URL("./sharpen_worker.js", import.meta.url), { type: "module" });
        worker.addEventListener("error", event => {
            console.warn("Scenery can't be sharpened here:", event.message);
            worker = null;
        });
        worker.addEventListener("message", ({ data }) => {
            if (data.id !== id) {
                data.image?.close();
                data.glow?.close();
            } else if (data.isDone) {
                layers.filter(({ sharp }) => sharp && sharp.id !== id).forEach(forget);
            } else {
                const layer = layers[data.index];
                const isFirst = !layer.sharp;
                forget(layer);
                // The first one fades in; a newer one just takes over.
                layer.sharp = { ...data.crop, id, image: data.image, glow: data.glow, shownFor: isFirst ? 0 : Infinity };
            }
        });
        handOverRocks(worker, layers).then(() => { isReady = true; }, error => console.warn("Scenery can't be sharpened here:", error));
    } catch {
        // Old browsers: zoomed in, the picture stays a little soft.
    }

    return {
        // scale: pixels per unit right now. getSeen(depth): the area that can be seen at that depth.
        update(elapsed, { zoom, scale, isMoving, getSeen }) {
            layers.forEach(({ sharp }) => { if (sharp) sharp.shownFor += elapsed; });
            if (!worker || !isReady) return;
            if (zoom < START_ZOOM) {
                if (!wanted) return;
                wanted = null;
                worker.postMessage({ id: ++id, parts: [] });
                layers.forEach(forget);
                return;
            }
            restedFor = isMoving ? 0 : restedFor + elapsed;
            if (restedFor < WAIT) return;
            const seen = getSeen(REFERENCE_DEPTH);
            const change = wanted ? scale / wanted.scale : 0;
            if (change > GOOD_ENOUGH.min && change < GOOD_ENOUGH.max && isInside(seen, wanted.area)) return;

            wanted = { area: grow(seen), scale };
            const parts = layers.filter(({ isSoft }) => !isSoft)
                .map(layer => ({ index: layer.index, crop: getCrop(layer, grow(getSeen(layer.depth))) }))
                .filter(({ crop }) => crop)
                .reverse();             // what is nearest first
            worker.postMessage({ id: ++id, scale: paintScale, cropScale: scale, parts });
        }
    };
}
