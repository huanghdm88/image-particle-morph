---
name: image-particle-morph
description: Add reversible 2D image-to-particle effects to web projects. Sample the image's colors into soft Gaussian points, scatter them along a wind field, and gather them back into the image. Use for requests such as 图片粒子飞散、粒子聚合成图形、高斯散点动画, or an Arana-style image reveal. This is a 2D visual effect, not 3D Gaussian Splatting or NeRF.
---

# Image Particle Morph

Add Arana-style image scatter and assembly using the bundled, dependency-free WebGL module. Particle targets come from sampled image pixels, so a transparent PNG or SVG can define a logo or silhouette just as a photo defines a rectangular image.

1. Read [the integration reference](references/integration.md), then copy [the runtime module](assets/image-particles.mjs) into the target project. Serve the target image from the same origin or a CORS-enabled host so the browser can read its pixels.
2. Keep the semantic `<img>` inside a dedicated, relatively positioned, clipped stage. Preserve its alt text and leave space around it for the flight. Pass the stage and image elements to the runtime after mounting.
3. Wire the effect to the project's intended interaction. Use `scatter()` and `assemble()` for timed transitions, or call `setProgress()` from an existing scroll or scrub controller. Progress `0` is the original image and `1` is the dispersed cloud. Call `destroy()` on unmount or before replacing the image.

```js
import { createImageParticles } from './image-particles.mjs';

const effect = await createImageParticles({ container: stage, image: img, seed: 42 });
scatterButton.addEventListener('click', () => effect.scatter());
assembleButton.addEventListener('click', () => effect.assemble());
```

Keep the image legible when the effect is unavailable and respect reduced-motion preferences. Check a full scatter-and-return cycle on the actual image, plus an interruption mid-flight. Confirm that the settled image is sharp, the stage has room for its flight on smaller screens, and the effect leaves no overlay on unmount. Use [the standalone demo](assets/demo/index.html) over a local HTTP server to check the bundled effect before adapting it.
