# Image particle integration

Copy [`image-particles.mjs`](../assets/image-particles.mjs) into the web project's source tree. Include the [MIT license notice](../LICENSE) when distributing a copy. The runtime uses Canvas 2D for a pixel sample and WebGL for drawing. It has no package dependencies or external assets. Serve the page over HTTP during development so the browser can load the module.

## HTML and CSS

```html
<div class="particle-stage">
  <img src="/images/logo.png" alt="Company logo" width="640" height="360">
</div>
<button type="button" id="scatter">Scatter</button>
<button type="button" id="assemble">Assemble</button>
```

```css
.particle-stage {
  position: relative;
  overflow: hidden;
  display: grid;
  place-items: center;
  min-height: 320px;
}
.particle-stage img {
  display: block;
  width: min(60%, 420px);
  height: auto;
  object-fit: contain;
  object-position: 50% 50%;
}
```

Mount after the elements are in the document. Use an undecorated, untransformed stage and image box. Put borders and padding on an outer wrapper. Use the image asset itself for filters, rounded corners, masks, or a fixed crop, since the canvas reads source pixels. Keep the image's opacity at 1 with no opacity transition for a seamless handoff. Common `object-fit` values and two-value `object-position` with keywords, percentages, or pixel offsets are supported. Keep controls above or outside the canvas layer. Reserve space around the image so the cloud has room to travel.

Use same-origin PNG, JPEG, WebP, or a self-contained SVG. For a CORS-enabled host, set `crossorigin="anonymous"` before assigning `src`, and ensure its response allows your origin. Keep image colors and alpha in the source file. Use an image with sufficient contrast against the stage so sparse grains remain visible. The effect falls back to the existing image if decoding, pixel access, WebGL, or motion preferences prevent animation.

## JavaScript

```js
import { createImageParticles } from './image-particles.mjs';

const container = document.querySelector('.particle-stage');
const image = container.querySelector('img');
const effect = await createImageParticles({ container, image, seed: 42 });
const scatter = document.querySelector('#scatter');
const assemble = document.querySelector('#assemble');
scatter.disabled = assemble.disabled = !effect.supported;
scatter.onclick = () => effect.scatter();
assemble.onclick = () => effect.assemble();
```

| Option | Default | Effect |
| --- | --- | --- |
| `duration` | `1750` | Milliseconds for the full range. A change of direction starts from the current position and scales the time to the remaining distance. Use `0` for instant jumps. |
| `maxParticles` | `13000` up to 640 CSS pixels wide, otherwise `27000` | Sampling budget before transparent pixels are skipped. Lower it for heavy pages or low-powered devices. |
| `grainSize` | `3.8` | Base diameter in CSS pixels. Individual grains vary in size. |
| `spread` | `1` | Scales the displacement. Raise it to spread beyond the stage edges or lower it to keep more grains close. |
| `wind` | `[0.62, -0.38]` | Bias along horizontal and vertical screen axes. Positive x points right, positive y points down. Components are clamped to `[-1, 1]`. |
| `seed` | `42` | Controls repeatable sampling and grain variation for a given layout. |

- `scatter()` animates to `1`. `assemble()` animates to `0`. Each promise resolves to the final progress reached by that call, including when another command interrupts it. Compare the returned progress with the requested endpoint before announcing completion.
- `setProgress(value)` cancels active autoplay and renders a clamped progress value. `0` displays the original `<img>`, and `1` holds the dispersed cloud. Feed scroll, range input, or a timeline into this method. Use one driver at a time.
- `progress` is the current value. `supported` reports whether the controller can animate. `reason` can help diagnose failures such as `image-cors`, `webgl-unavailable`, or `reduced-motion`.
- `destroy()` stops animation, removes the canvas, and restores the original inline opacity. Call it when a view unmounts. For React, put initialization in an effect and store the controller in a ref. If unmount happens while `await createImageParticles(...)` is pending, immediately destroy the controller it eventually returns. The equivalent applies to Vue and Svelte lifecycle hooks.

## Interaction details

Both directions use the same sampled colors and paths. Arana's broad wind folds and local capture timing drive the move. Bright areas and bright contour edges become sharp sooner during assembly. A shared timing texture controls the image handoff and suppresses coarse grains in areas that are already sharp. At rest the canvas is hidden and the DOM image renders at its native quality.

For an opening reveal, call `setProgress(1)` once after initialization, then call `assemble()` on the intended trigger. For scroll, map the existing scroll progress to `setProgress(1 - value)` to assemble as the user advances. Bind pointer and keyboard interactions to standard buttons when images are used as triggers. Check the target image at mobile width, reverse a transition halfway, and confirm the final original is crisp. For the bundled sample, run `python3 -m http.server --bind 127.0.0.1 --directory assets` from the skill folder and open `/demo/`.
