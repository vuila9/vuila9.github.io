// ---------------------------------------------------------------------------
// Scenery - paints parts of the layers again, larger, without holding up the animation.
// First gets the rocks of every layer from sharpen.js, then requests: { id, scale, cropScale,
// parts: [{ index, crop }] }. Answers with one picture per part. A newer request replaces the one it
// is working on.
// ---------------------------------------------------------------------------
import { paintCrop } from "./scene.js";

let latest = 0;
let rocks = [];                     // per layer

self.addEventListener("message", async ({ data }) => {
    if (data.rocks) {
        rocks = data.rocks;
        return;
    }
    const { id, scale, cropScale, parts } = data;
    latest = id;
    for (const { index, crop } of parts) {
        await new Promise(resolve => setTimeout(resolve));      // lets a newer request in
        if (id !== latest) return;
        const [image, glow] = paintCrop(index, scale, crop, cropScale, rocks[index]);
        self.postMessage({ id, index, crop, image, glow }, [image, glow]);
    }
    self.postMessage({ id, isDone: true });
});
