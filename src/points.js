export const spatialModes = ['quantum', 'globe', 'ripple']
export const flightModes = ['flow', 'orbit', 'eclipse', 'helix', 'bloom', 'glitch', 'rain', 'fireworks', ...spatialModes]

// Each vertex is one destination cell. Its two attributes point to the
// matching source cell and carry that source pixel's unchanged RGBA bytes.
const vertex = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in uint origin;
layout(location=1) in vec4 rgba;
uniform uvec2 size;
uniform float progress;
uniform int effect;
uniform vec2 camera;
out vec4 color;

vec2 cell(uint i) {
  return (vec2(i % size.x, i / size.x) + 0.5) / vec2(size);
}

// Deterministic per-pixel variation keeps reverse playback and scrubbing exact.
vec2 noisePair(uint i) {
  uint h = i * 747796405u + 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  h ^= h >> 22u;
  return vec2(h >> 16u, h & 65535u) / 65535.0;
}

float wave(vec2 p) {
  if (effect == 1) {
    float r = length(p - 0.5);
    return clamp(r * (0.95 + r) + 0.04 * sin(12.0 * p.x + 8.0 * p.y), 0.0, 1.0);
  }
  return clamp(p.x + 0.09 * sin(7.0 * p.y + 3.0 * p.x)
                   + 0.03 * sin(15.0 * p.y - 4.0 * p.x), 0.0, 1.0);
}

vec2 spiral(vec2 a, vec2 b, float t, float pulse, vec2 jitter) {
  vec2 u = a - 0.5, v = b - 0.5;
  float r = mix(length(u), length(v), t) + pulse * (0.04 + 0.055 * jitter.x);
  // A pixel at the exact center has no intrinsic angle.
  if (u == vec2(0.0)) u.x = 1.0;
  if (v == vec2(0.0)) v.x = 1.0;
  float arc = atan(u.x * v.y - u.y * v.x, dot(u, v));
  if (arc < 0.9) arc += 6.2831853;
  float angle = arc * t + pulse * (0.3 * jitter.y - 0.85 * r);
  float c = cos(angle), s = sin(angle);
  return 0.5 + r * mat2(c, s, -s, c) * normalize(u);
}

const float TAU = 6.2831853;
vec2 direction(float angle) { return vec2(cos(angle), sin(angle)); }

// These paths are parameterized by the image grid. Longitude takes the
// shorter route across the seam. Latitude and height carry the picture.
mat2 rotate2(float angle) {
  vec2 v = direction(angle);
  return mat2(v.x, v.y, -v.y, v.x);
}

void spatial(vec2 a, vec2 b) {
  float t = progress;
  float phase = TAU * t;
  float lum = dot(rgba.rgb, vec3(0.21, 0.72, 0.07));
  float lift = smoothstep(0.0, 0.29, t) * (1.0 - smoothstep(0.71, 1.0, t));
  float transfer = smoothstep(0.33, 0.67, t);
  vec2 uv = mix(a, b, transfer);
  float longitude = TAU * (a.x + transfer * (b.x - a.x - round(b.x - a.x)));
  vec3 p;

  if (effect == 8) {
    // A (2,3) torus knot. Each image column forms a cross-section.
    float u = longitude + phase * 0.67;
    float v = TAU * uv.y + u * 3.0 - phase;
    vec2 axis = direction(2.0 * u);
    vec2 bend = direction(3.0 * u);
    float standing = cos(6.0 * u) * sin(2.0 * phase);
    float tube = 0.050 + 0.030 * lum + 0.013 * standing;
    vec2 section = tube * direction(v);
    p = vec3(axis * (0.25 + 0.105 * bend.x + section.x),
             0.145 * bend.y + section.y);
    p.yz = rotate2(0.65 * sin(phase + 0.6)) * p.yz;
    p.xy = rotate2(-phase * 0.5) * p.xy;
  } else if (effect == 9) {
    float angle = longitude - 3.14159 + (t - 0.5) * TAU * 1.6;
    float latitude = (uv.y - 0.5) * 3.14159;
    float radius = 0.365 + 0.055 * lum;
    p = radius * vec3(cos(latitude) * sin(angle), sin(latitude), cos(latitude) * cos(angle));
    p.xy = rotate2(-0.32) * p.xy;
  } else {
    // Two expanding wave fronts interfere across a relief map.
    vec2 xy = uv - 0.5;
    vec2 focus = vec2(0.22, 0.06);
    float waves = sin(31.0 * length(xy + focus) - phase * 3.0)
                + sin(31.0 * length(xy - focus) - phase * 3.0);
    p = vec3(0.61 * xy, 0.052 * waves + 0.14 * (lum - 0.5));
    p.xy = rotate2(phase * 0.8) * p.xy;
    p.yz = rotate2(0.94) * p.yz;
  }

  p.xz = rotate2(camera.x) * p.xz;
  p.yz = rotate2(camera.y) * p.yz;
  vec2 grid = vec2(size);
  vec2 aspect = grid / min(grid.x, grid.y);
  vec3 world = mix(vec3((uv - 0.5) * aspect, 0.0), p, lift);
  float w = 1.0 - world.z / 1.55;
  gl_Position = vec4(2.0 * world.xy / aspect * vec2(1.0, -1.0), -world.z, w);
  gl_PointSize = max(1.0, (1.0 + 0.25 * lift) / w);
  color = rgba;
}

// Each particle travels through a moving formation. Seed values depend only
// on the destination, so pausing and seeking retrace the same flight.
vec2 formation(vec2 a, vec2 b, vec2 seed, float t) {
  float spin = TAU * progress;
  float tone = dot(rgba.rgb, vec3(0.21, 0.72, 0.07));
  vec2 q;
  if (effect == 2) {
    // Differential rotation folds a disc into two luminous spiral arms.
    float r = 0.115 + 0.365 * (1.0 - tone) + 0.025 * seed.y;
    float theta = spin * 1.7 / (r + 0.3) + 3.14159 * step(0.5, seed.x)
                + (seed.y - 0.5) * (0.8 + 3.0 * r);
    q = 0.5 + r * direction(theta);
  } else if (effect == 3) {
    float x = mix(a.x, b.x, t);
    float theta = x * TAU * 1.6 + spin * 2.0;
    float strand = seed.x < 0.5 ? -1.0 : 1.0;
    if (seed.x < 0.18) {
      strand = 2.0 * seed.y - 1.0;
      x = floor(x * 34.0) / 34.0;
    }
    q = vec2(x, 0.5 + 0.305 * strand * sin(theta));
    q += (seed - 0.5) * vec2(0.025, 0.12) * (1.0 + 0.5 * strand * cos(theta));
  } else if (effect == 4) {
    // Counter-rotating petal layers, with bright pixels tracing the tips.
    float theta = TAU * seed.y;
    float layer = step(0.5, seed.x);
    float r = 0.055 + (0.14 + 0.27 * tone) * (0.55 + 0.45 * cos(8.0 * theta));
    r += 0.045 * seed.x;
    q = 0.5 + r * direction(theta + spin * (layer - 0.5) + r * sin(spin));
  } else if (effect == 5) {
    // Tear horizontal scanlines into bands with independent delays.
    float row = floor(mix(a.y, b.y, t) * 48.0);
    float shift = sin(74.0 * row + floor(progress * 26.0) * 1.7);
    q = vec2(mix(a.x, b.x, t) + 0.41 * shift, (row + seed.x * 0.8) / 48.0);
  } else if (effect == 6) {
    float column = floor(a.x * 70.0);
    float speed = 1.4 + 0.8 * cos(column * 53.0);
    float head = fract(a.y * 0.08 + column * 0.617 + progress * speed);
    q = vec2((column + 0.58 * seed.x) / 70.0, head - 0.55 * (1.0 - tone) * seed.y);
  } else {
    float group = floor(seed.x * 7.0);
    vec2 center = vec2(0.14 + group * 0.12, 0.26 + 0.22 * cos(group * 2.7));
    float phase = clamp((progress - 0.25 - 0.12 * sin(group * 5.1)) * 2.25, 0.0, 1.0);
    float ray = floor(seed.y * 42.0) / 42.0;
    float speed = 0.1 + 0.34 * fract(seed.x * 7.0);
    q = center + speed * phase * direction(TAU * ray + group + 0.05 * tone);
    q.y += 0.37 * phase * phase;
  }
  float envelope = smoothstep(0.0, 0.38, t) * (1.0 - smoothstep(0.62, 1.0, t));
  return mix(mix(a, b, t), q, envelope);
}

void main() {
  vec2 a = cell(origin), b = cell(uint(gl_VertexID));
  if (effect >= 8) { spatial(a, b); return; }
  vec2 seed = noisePair(uint(gl_VertexID));
  float start = 0.77 * wave(a) + 0.05 * seed.x;
  float end = 0.77 * wave(b) + 0.05 * seed.y;
  // When the wave reaches the landing site first, stagger that trip inside
  // the interval instead of forcing every backward trip through one instant.
  if (start > end) start = end = mix(end, start, seed.x);
  float t = smoothstep(start, end + 0.18, progress);
  if (effect >= 2) {
    float delay = 0.12 * seed.x + 0.09 * a.y;
    t = clamp((progress - delay) / 0.79, 0.0, 1.0);
  }
  float pulse = 4.0 * t * (1.0 - t);
  vec2 p = mix(a, b, t);
  if (pulse > 0.0) {
    if (effect >= 2) {
      p = formation(a, b, seed, t);
    } else if (effect == 1) {
      p = spiral(a, b, t, pulse, seed - 0.5);
    } else {
      vec2 current = vec2(0.06 * cos(8.0 * p.y + 4.0 * progress),
                          0.12 * sin(9.0 * p.x + 4.0 * p.y - 6.0 * progress));
      p += pulse * (current + 0.07 * (seed - 0.5));
    }
    // Reflect excursions at the edge instead of clipping particles.
    p = 1.0 - abs(mod(p, 2.0) - 1.0);
  }
  vec2 pixel = min(floor(p * vec2(size)), vec2(size) - 1.0) + 0.5;
  vec2 clip = (pixel / vec2(size) * 2.0 - 1.0) * vec2(1.0, -1.0);
  // Prefer landed and stationary pixels when multiple paths cross a cell.
  gl_Position = vec4(clip, 0.8 * pulse - 0.1 * t, 1.0);
  gl_PointSize = 1.0;
  color = rgba;
}`

const fragment = `#version 300 es
precision highp float;
in vec4 color;
out vec4 pixel;
void main() { pixel = color; }`

export function createPoints(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, depth: true, antialias: false, premultipliedAlpha: false,
  })
  if (!gl) return null

  const program = gl.createProgram()
  if (!program) return null
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    if (!shader) {
      gl.deleteProgram(program)
      return null
    }
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Pixel shader unavailable', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }

  gl.useProgram(program)
  gl.disable(gl.DITHER)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  const size = gl.getUniformLocation(program, 'size')
  const progress = gl.getUniformLocation(program, 'progress')
  const camera = gl.getUniformLocation(program, 'camera')
  const effect = gl.getUniformLocation(program, 'effect')
  const origins = gl.createBuffer()
  const colors = gl.createBuffer()
  const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  const maxSide = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  let count = 0

  return {
    load(width, height, from, result) {
      count = 0
      if (!origins || !colors || gl.isContextLost() || width < 1 || height < 1 ||
          width > maxWidth || height > maxHeight || Math.max(width, height) > maxSide ||
          from.length !== width * height || result.length !== from.length * 4) return false

      // Shrink first when changing aspect ratio to avoid a huge interim buffer.
      if (canvas.height > height) canvas.height = height
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) return false

      gl.viewport(0, 0, width, height)
      gl.uniform2ui(size, width, height)
      gl.bindBuffer(gl.ARRAY_BUFFER, origins)
      gl.bufferData(gl.ARRAY_BUFFER, from, gl.STATIC_DRAW)
      gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0)
      gl.enableVertexAttribArray(0)
      gl.bindBuffer(gl.ARRAY_BUFFER, colors)
      gl.bufferData(gl.ARRAY_BUFFER, result, gl.STATIC_DRAW)
      gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 0, 0)
      gl.enableVertexAttribArray(1)
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return false
      count = from.length
      return true
    },
    draw(mode, time, view) {
      gl.uniform2fv(camera, view)
      gl.uniform1i(effect, flightModes.indexOf(mode))
      gl.uniform1f(progress, time)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.drawArrays(gl.POINTS, 0, count)
    },
  }
}
