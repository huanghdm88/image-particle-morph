// 2D image particles. Local capture timing and wind folds adapted from Arana.
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (min, max, value) => {
  const t = clamp((value - min) / (max - min));
  return t * t * (3 - 2 * t);
};
const timingUniforms = `
  uniform sampler2D uTiming;
  uniform highp float uFormation;
  const float grainLead = .035;
  const float grainTail = .045;
`;
const screenUniforms = `
  uniform highp vec2 uStage;
  uniform highp vec4 uImageRect;
`;
const imageVertex = `
  attribute vec2 aUV;
  ${screenUniforms}
  varying mediump vec2 vUV;
  void main() {
    vUV = aUV;
    vec2 point = uImageRect.xy + aUV * uImageRect.zw;
    gl_Position = vec4(point / uStage * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  }
`;
const imageFragment = `
  precision mediump float;
  ${timingUniforms}
  uniform sampler2D uPhoto;
  varying mediump vec2 vUV;
  void main() {
    float arrival = texture2D(uTiming, vUV).a;
    float visibility = clamp((uFormation + .11 - arrival) / .055, 0., 1.);
    vec4 color = texture2D(uPhoto, vUV);
    gl_FragColor = vec4(color.rgb, color.a * visibility);
  }
`;
const particleVertex = `
  precision highp float;
  attribute vec2 aUV;
  attribute vec4 aColor;
  attribute vec3 aVariation;
  attribute vec2 aTiming;
  ${screenUniforms}
  uniform highp float uFormation;
  uniform float uSpread;
  uniform float uGrainSize;
  uniform float uRatio;
  uniform vec2 uWind;
  varying mediump vec4 vColor;
  varying mediump float vFlight;

  vec2 windField(vec2 point, float time) {
    float broad = sin(point.y * 7. + point.x * 3.8 + time * .34);
    float fold = sin(point.x * 9. - point.y * 4.4 - time * .47 + broad * 1.4);
    float curl = cos(point.y * 12. + point.x * 6.2 + time * .28 + fold * .65);
    return vec2(.57 * broad + .38 * fold + .16 * curl,
                .31 * broad - .36 * fold + .26 * curl);
  }

  void main() {
    float age = clamp((uFormation - aTiming.x) / max(.1, aTiming.y - aTiming.x), 0., 1.);
    float transport = pow(1. - age, 2.15);
    float phase = aVariation.x * 6.2831853;
    vec2 cloud = vec2(cos(phase), sin(phase)) * sqrt(aVariation.y);
    vec2 target = uImageRect.xy + aUV * uImageRect.zw;
    vec2 destination = uStage * (vec2(.5) + uWind * .19 + cloud * vec2(.53, .48));
    vec2 parcel = target + (destination - target) * transport * uSpread;
    float loose = 4. * transport * (1. - transport);
    vec2 gust = windField(parcel / uStage, (1. - uFormation) * 5.);
    vec2 flutter = vec2(sin(phase + age * 7.), cos(phase * .7 + age * 5.));
    float scale = min(uStage.x, uStage.y);
    vec2 point = parcel + (gust * .12 + flutter * .034) * loose * scale * uSpread;
    gl_Position = vec4(point / uStage * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    gl_PointSize = uGrainSize * mix(.53, 1.38, aVariation.z) * uRatio;
    float released = 1. - smoothstep(aTiming.y - .065, aTiming.y + .045, uFormation);
    vColor = vec4(aColor.rgb, aColor.a * released * mix(.66, .99, aVariation.z));
    vFlight = transport;
  }
`;
const particleFragment = `
  precision mediump float;
  ${screenUniforms}
  ${timingUniforms}
  uniform highp vec2 uBufferSize;
  varying mediump vec4 vColor;
  varying mediump float vFlight;
  void main() {
    vec2 q = gl_PointCoord * 2. - 1.;
    vec2 elliptical = mat2(.958, .287, -.287, .958) * q;
    elliptical.y *= mix(1., 1.58, vFlight);
    float r2 = dot(elliptical, elliptical);
    float shape = exp(-3.6 * r2) * (1. - smoothstep(.49, 1., r2));
    highp vec2 screen = vec2(gl_FragCoord.x / uBufferSize.x, 1. - gl_FragCoord.y / uBufferSize.y) * uStage;
    highp vec2 uv = (screen - uImageRect.xy) / uImageRect.zw;
    float visibility = 1.;
    if (all(greaterThanEqual(uv, vec2(0.))) && all(lessThanEqual(uv, vec2(1.)))) {
      float arrival = texture2D(uTiming, uv).a;
      visibility = 1. - smoothstep(arrival - grainLead, arrival + grainTail, uFormation);
    }
    gl_FragColor = vec4(vColor.rgb, vColor.a * shape * visibility);
  }
`;

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function imageOffset(position, space, axis) {
  if (position === 'center') return space / 2;
  if (position === (axis === 0 ? 'left' : 'top')) return 0;
  if (position === (axis === 0 ? 'right' : 'bottom')) return space;
  if (/^-?[\d.]+%$/.test(position)) return space * parseFloat(position) / 100;
  if (/^-?[\d.]+px$/.test(position)) return parseFloat(position);
  throw new Error('Use a two-value object-position with keywords, percentages or pixels.');
}

function rasterize(image, style, width, height, maxTextureSize) {
  const { naturalWidth, naturalHeight, ownerDocument } = image;
  const contain = Math.min(width / naturalWidth, height / naturalHeight);
  const cover = Math.max(width / naturalWidth, height / naturalHeight);
  const scales = { contain, cover, none: 1, 'scale-down': Math.min(1, contain) };
  const scale = scales[style.objectFit];
  const paintedWidth = scale === undefined ? width : naturalWidth * scale;
  const paintedHeight = scale === undefined ? height : naturalHeight * scale;
  const positions = style.objectPosition.split(/\s+/);
  if (positions.length !== 2) throw new Error('Unsupported object-position.');
  const x = imageOffset(positions[0], width - paintedWidth, 0);
  const y = imageOffset(positions[1], height - paintedHeight, 1);
  const ratio = Math.min(2, Math.min(maxTextureSize, 1600) / Math.max(width, height),
    Math.sqrt(1800000 / (width * height)));
  const raster = ownerDocument.createElement('canvas');
  raster.width = Math.max(1, Math.round(width * ratio));
  raster.height = Math.max(1, Math.round(height * ratio));
  const context = raster.getContext('2d', { willReadFrequently: true });
  context.scale(raster.width / width, raster.height / height);
  context.drawImage(image, x, y, paintedWidth, paintedHeight);
  const pixels = context.getImageData(0, 0, raster.width, raster.height).data;
  return { raster, pixels };
}

// Arana's timing field: brighter details and illuminated edges arrive sooner.
// Keep the same quantized field for point arrival, point suppression, and photo reveal.
function buildTiming(raster) {
  const scale = 72 / Math.max(raster.width, raster.height);
  const canvas = raster.ownerDocument.createElement('canvas');
  const width = canvas.width = Math.max(2, Math.round(raster.width * scale));
  const height = canvas.height = Math.max(2, Math.round(raster.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(raster, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(rgba.length);
  const luminance = new Float32Array(width * height);
  for (let i = 0; i < luminance.length; i++) {
    const offset = i * 4;
    const light = rgba[offset] * .2126 + rgba[offset + 1] * .7152 + rgba[offset + 2] * .0722;
    luminance[i] = light * rgba[offset + 3] / (255 * 255);
  }
  const at = (x, y) => luminance[clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tx = (x + .5) / width;
      const ty = (y + .5) / height;
      const light = at(x, y);
      const local = (at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2)) * .25;
      const contrast = clamp((light - local) * 4);
      const slope = Math.hypot(at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1)) * .5;
      const contour = clamp((slope * 2.7 + contrast * .9) * smooth(.18, .64, light));
      const front = .72 * (1 - ty) + .28 * tx;
      const fold = .014 * Math.sin(tx * 7.3 + ty * 5.1) + .009 * Math.sin(tx * 13.1 - ty * 8.9 + 1.7);
      const arrival = clamp(.315 + .34 * (1 - smooth(.12, .82, light)) + .155 * front - .075 * contour - .025 * contrast + fold, .20, .90);
      const offset = (y * width + x) * 4;
      data[offset] = Math.round(clamp(arrival * .28 - .045 + front * .02 + fold * .3, 0, .28) * 255);
      data[offset + 3] = Math.round(arrival * 255);
    }
  }
  return { width, height, data };
}

function sampleTiming({ width, height, data }, x, y, channel) {
  const fx = clamp(x * width - .5, 0, width - 1);
  const fy = clamp(y * height - .5, 0, height - 1);
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const x1 = Math.min(ix + 1, width - 1), y1 = Math.min(iy + 1, height - 1);
  const rx = fx - ix, ry = fy - iy;
  const at = (px, py) => data[(py * width + px) * 4 + channel];
  const top = at(ix, iy) * (1 - rx) + at(x1, iy) * rx;
  const bottom = at(ix, y1) * (1 - rx) + at(x1, y1) * rx;
  return (top * (1 - ry) + bottom * ry) / 255;
}

function sampleParticles(raster, pixels, timing, count, seed) {
  const random = makeRandom(seed);
  const { width, height } = raster;
  const columns = Math.min(width, count, Math.max(1, Math.floor(Math.sqrt(count * width / height))));
  const rows = Math.min(height, Math.floor(count / columns));
  const points = new Float32Array(columns * rows * 11);
  let offset = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column + .15 + .70 * random()) / columns;
      const y = (row + .15 + .70 * random()) / rows;
      const index = (Math.floor(y * height) * width + Math.floor(x * width)) * 4;
      const phase = random(), distance = random(), size = random();
      if (pixels[index + 3] < 16) continue;
      points[offset++] = x;
      points[offset++] = y;
      for (let channel = 0; channel < 4; channel++) points[offset++] = pixels[index + channel] / 255;
      points[offset++] = phase;
      points[offset++] = distance;
      points[offset++] = size;
      points[offset++] = sampleTiming(timing, x, y, 0);
      points[offset++] = sampleTiming(timing, x, y, 3);
    }
  }
  return points.subarray(0, offset);
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false,
    stencil: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL is unavailable.');
  const shaders = [], programs = [], buffers = [], textures = [];
  function shader(type, code) {
    const value = gl.createShader(type);
    shaders.push(value);
    gl.shaderSource(value, code);
    gl.compileShader(value);
    if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(value));
    return value;
  }
  function program(vertex, fragment, attributes, uniforms) {
    const value = gl.createProgram();
    programs.push(value);
    gl.attachShader(value, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(value, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(value);
    if (!gl.getProgramParameter(value, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(value));
    return {
      value,
      attrs: attributes.map(name => gl.getAttribLocation(value, name)),
      u: Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(value, name)])),
    };
  }
  function buffer() {
    const value = gl.createBuffer();
    buffers.push(value);
    return value;
  }
  function texture(unit) {
    const value = gl.createTexture();
    textures.push(value);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, value);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  function dispose() {
    for (const value of shaders) gl.deleteShader(value);
    for (const value of programs) gl.deleteProgram(value);
    for (const value of buffers) gl.deleteBuffer(value);
    for (const value of textures) gl.deleteTexture(value);
  }
  const shared = ['uStage', 'uImageRect', 'uTiming', 'uFormation'];
  try {
    const photo = program(imageVertex, imageFragment, ['aUV'], [...shared, 'uPhoto']);
    const grains = program(particleVertex, particleFragment, ['aUV', 'aColor', 'aVariation', 'aTiming'],
      [...shared, 'uSpread', 'uGrainSize', 'uRatio', 'uWind', 'uBufferSize']);
    const quad = buffer();
    const grainBuffer = buffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    texture(0);
    texture(1);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    let count = 0;
    function use({ value, u }, rect, viewport, formation) {
      gl.useProgram(value);
      gl.uniform2fv(u.uStage, viewport);
      gl.uniform4fv(u.uImageRect, rect);
      gl.uniform1f(u.uFormation, formation);
      gl.uniform1i(u.uTiming, 1);
    }
    return {
      maxTextureSize,
      upload(raster, timing, points) {
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, raster);
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, timing.width, timing.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, timing.data);
        gl.bindBuffer(gl.ARRAY_BUFFER, grainBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
        count = points.length / 11;
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Could not upload image particles.');
      },
      draw(rect, viewport, progress, ratio, spread, grainSize, wind) {
        const formation = 1 - progress;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (formation > .08) {
          use(photo, rect, viewport, formation);
          gl.uniform1i(photo.u.uPhoto, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, quad);
          gl.enableVertexAttribArray(photo.attrs[0]);
          gl.vertexAttribPointer(photo.attrs[0], 2, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.disableVertexAttribArray(photo.attrs[0]);
        }
        use(grains, rect, viewport, formation);
        gl.uniform1f(grains.u.uSpread, spread);
        gl.uniform1f(grains.u.uGrainSize, grainSize);
        gl.uniform1f(grains.u.uRatio, ratio);
        gl.uniform2fv(grains.u.uWind, wind);
        gl.uniform2f(grains.u.uBufferSize, canvas.width, canvas.height);
        gl.bindBuffer(gl.ARRAY_BUFFER, grainBuffer);
        const sizes = [2, 4, 3, 2];
        const offsets = [0, 8, 24, 36];
        grains.attrs.forEach((location, index) => {
          gl.enableVertexAttribArray(location);
          gl.vertexAttribPointer(location, sizes[index], gl.FLOAT, false, 44, offsets[index]);
        });
        gl.drawArrays(gl.POINTS, 0, count);
        grains.attrs.forEach(location => gl.disableVertexAttribArray(location));
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function staticController(reason) {
  return {
    supported: false, reason, progress: 0,
    scatter: () => Promise.resolve(0), assemble: () => Promise.resolve(0),
    setProgress: () => 0, destroy() {},
  };
}

/** Create a reversible particle overlay in a positioned container around an HTMLImageElement. */
export async function createImageParticles({
  container, image, seed = 42, maxParticles, duration = 1750, grainSize = 3.8,
  spread = 1, wind = [.62, -.38],
} = {}) {
  if (!container?.contains(image) || image?.tagName !== 'IMG') {
    throw new TypeError('Pass an <img> and its containing stage to createImageParticles.');
  }
  const doc = image.ownerDocument;
  const view = doc.defaultView;
  const media = view.matchMedia('(prefers-reduced-motion: reduce)');
  if (media.matches) return staticController('reduced-motion');
  try {
    await image.decode();
  } catch {
    return staticController('image-decode');
  }

  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%',
    zIndex: '1', pointerEvents: 'none', visibility: 'hidden',
  });
  let renderer;
  try {
    renderer = createRenderer(canvas);
  } catch {
    return staticController('webgl-unavailable');
  }

  let viewport, rect, ratio, rasterKey, observer;
  let progress = 0, run, frame = 0, destroyed = false, imageHeld = false, reason = '';
  let previousOpacity, previousPriority;
  const numeric = (value, fallback) => Number.isFinite(value) ? value : fallback;
  const direction = [clamp(numeric(wind?.[0], .62), -1, 1), clamp(numeric(wind?.[1], -.38), -1, 1)];
  const pointSize = clamp(numeric(grainSize, 3.8), .75, 12);
  const distance = clamp(numeric(spread, 1), .2, 2);
  const time = Math.max(0, numeric(duration, 1750));

  function showImage() {
    if (imageHeld) {
      if (previousOpacity) image.style.setProperty('opacity', previousOpacity, previousPriority);
      else image.style.removeProperty('opacity');
      imageHeld = false;
    }
    canvas.style.visibility = 'hidden';
  }

  function draw() {
    if (progress === 0 || !viewport) {
      showImage();
      return;
    }
    renderer.draw(rect, viewport, progress, ratio, distance, pointSize, direction);
    if (!imageHeld) {
      previousOpacity = image.style.getPropertyValue('opacity');
      previousPriority = image.style.getPropertyPriority('opacity');
      image.style.setProperty('opacity', '0', 'important');
      imageHeld = true;
    }
    canvas.style.visibility = 'visible';
  }

  function measure() {
    const stage = container.getBoundingClientRect();
    const box = image.getBoundingClientRect();
    if (!stage.width || !stage.height || !box.width || !box.height) {
      viewport = null;
      showImage();
      return;
    }
    const style = view.getComputedStyle(image);
    const compact = stage.width <= 640;
    const budget = Math.round(clamp(numeric(maxParticles, compact ? 13000 : 27000), 1, 80000));
    const key = [image.currentSrc, box.width, box.height, style.objectFit, style.objectPosition, budget].join('|');
    viewport = [stage.width, stage.height];
    rect = [box.left - stage.left, box.top - stage.top, box.width, box.height];
    ratio = Math.min(view.devicePixelRatio || 1, 1.5, Math.sqrt(2600000 / (stage.width * stage.height)));
    const width = Math.max(1, Math.round(stage.width * ratio));
    const height = Math.max(1, Math.round(stage.height * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (key !== rasterKey) {
      const { raster, pixels } = rasterize(image, style, box.width, box.height, renderer.maxTextureSize);
      const timing = buildTiming(raster);
      const points = sampleParticles(raster, pixels, timing, budget, numeric(seed, 42));
      if (!points.length) throw new Error('The image has no sampled visible pixels.');
      renderer.upload(raster, timing, points);
      rasterKey = key;
    }
    draw();
  }

  function stop() {
    view.cancelAnimationFrame(frame);
    frame = 0;
    const last = run;
    run = null;
    last?.resolve(progress);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stop();
    showImage();
    progress = 0;
    observer?.disconnect();
    view.removeEventListener('resize', refresh);
    media.removeEventListener('change', onMotionPreference);
    image.removeEventListener('load', onImageLoad);
    canvas.removeEventListener('webglcontextlost', onContextLoss);
    renderer.dispose();
    canvas.remove();
  }

  function refresh() {
    if (destroyed || media.matches) return;
    try {
      measure();
    } catch (error) {
      reason = error.name === 'SecurityError' ? 'image-cors' : 'image-sampling';
      destroy();
    }
  }

  function onImageLoad() {
    rasterKey = null;
    refresh();
  }

  function onMotionPreference() {
    if (media.matches) {
      reason = 'reduced-motion';
      stop();
      progress = 0;
      showImage();
    } else {
      reason = '';
      refresh();
    }
  }

  function onContextLoss() {
    reason = 'webgl-context-lost';
    destroy();
  }

  function setProgress(value) {
    if (destroyed || media.matches || !Number.isFinite(value)) return progress;
    stop();
    progress = clamp(value);
    draw();
    return progress;
  }

  function tick(now) {
    const active = run;
    if (!active) return;
    const t = clamp((now - active.started) / active.duration);
    progress = active.from + (active.to - active.from) * smooth(0, 1, t);
    if (t === 1) progress = active.to;
    draw();
    if (t < 1) frame = view.requestAnimationFrame(tick);
    else stop();
  }

  function animate(to) {
    if (destroyed || media.matches) return Promise.resolve(0);
    stop();
    const duration = time * Math.abs(to - progress);
    if (!duration) return Promise.resolve(setProgress(to));
    return new Promise(resolve => {
      run = { started: view.performance.now(), from: progress, to, duration, resolve };
      frame = view.requestAnimationFrame(tick);
    });
  }

  container.append(canvas);
  canvas.addEventListener('webglcontextlost', onContextLoss);
  image.addEventListener('load', onImageLoad);
  media.addEventListener('change', onMotionPreference);
  view.addEventListener('resize', refresh);
  if (view.ResizeObserver) {
    observer = new view.ResizeObserver(refresh);
    observer.observe(container);
    observer.observe(image);
  }
  refresh();
  if (destroyed) return staticController(reason);
  return {
    get supported() { return !destroyed && !media.matches; },
    get reason() { return reason; },
    get progress() { return progress; },
    scatter: () => animate(1), assemble: () => animate(0), setProgress, destroy,
  };
}
