// Each vertex is one destination cell. Its two attributes point to the
// matching source cell and carry that source pixel's unchanged RGBA bytes.
const vertex = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in uint origin;
layout(location=1) in vec4 rgba;
uniform uvec2 size;
uniform float progress;
uniform bool orbit;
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
  if (orbit) {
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

void main() {
  vec2 a = cell(origin), b = cell(uint(gl_VertexID));
  vec2 seed = noisePair(uint(gl_VertexID));
  float start = 0.77 * wave(a) + 0.05 * seed.x;
  float end = 0.77 * wave(b) + 0.05 * seed.y;
  // When the wave reaches the landing site first, stagger that trip inside
  // the interval instead of forcing every backward trip through one instant.
  if (start > end) start = end = mix(end, start, seed.x);
  float t = smoothstep(start, end + 0.18, progress);
  float pulse = 4.0 * t * (1.0 - t);
  vec2 p = mix(a, b, t);
  if (pulse > 0.0) {
    if (orbit) {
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
  const orbit = gl.getUniformLocation(program, 'orbit')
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
    draw(mode, time) {
      gl.uniform1i(orbit, mode === 'orbit' ? 1 : 0)
      gl.uniform1f(progress, time)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.drawArrays(gl.POINTS, 0, count)
    },
  }
}
