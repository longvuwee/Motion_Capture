/**
 * The room is drawn in two passes.
 *
 * 1. Geometry writes meaning, not color, into a render target:
 *      r = tone, g = light color, b = 1 for black-and-white cutouts, a = waves color
 * 2. A full-screen quad turns that into a small dithered palette.
 *    Recoloring is therefore three uniforms.
 */

export const surfaceVertex = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormalW;
varying vec2 vUv;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/** Flattens a painting onto the last wall, along the light from the pendant lamp: its shadow. */
export const wallShadowVertex = /* glsl */ `
uniform vec3 uPendant;
uniform vec3 uRoomMax;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec2 vUv;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 ray = world.xyz - uPendant;
  world.xyz = uPendant + ray * (uRoomMax.x - uPendant.x) / ray.x;
  // Just in front of the wall, and behind the paintings
  world.x -= 0.004;
  vPos = world.xyz;
  vNormalW = vec3(-1.0, 0.0, 0.0);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/** How far the bar lamps' light spreads sideways for each meter it falls. */
export const BEAM_SPREAD = 0.65

const lighting = /* glsl */ `
#define BEAM_SPREAD ${BEAM_SPREAD.toFixed(3)}
uniform float uTime;
uniform vec3 uPendant;
uniform vec3 uFloorLamp;
uniform vec3 uGuitarLamp;
uniform vec3 uKitchenLamp;
/** The two lamps hanging over the bar, and how bright each one is right now. */
uniform vec3 uBarLamps[2];
uniform float uBarPower[2];
/** 0 while the visitor stands, 1 once they sit next to the man. Softens the bar lamps and lights his face. */
uniform float uSeated;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec2 vUv;

float lampAt(vec3 p, vec3 n, vec3 lamp, float reach) {
  vec3 d = lamp - p;
  float r = length(d);
  float facing = dot(n, d / r) * 0.5 + 0.5;
  return facing * facing / (1.0 + (r * r) / (reach * reach));
}

// Light falling out of the two bar lamps, in cones as wide as the beams in kitchen.ts.
float barLight(vec3 p, vec3 n) {
  float total = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 d = uBarLamps[i] - p;
    float spread = length(d.xz) / max(d.y, 0.001);
    float cone = step(0.0, d.y) * (1.0 - smoothstep(BEAM_SPREAD * 0.72, BEAM_SPREAD, spread));
    total += uBarPower[i] * cone * max(dot(n, normalize(d)), 0.0) / (1.0 + 0.45 * dot(d, d));
  }
  // The counter keeps it off whatever is lower down, and his shoulders keep it off his lower back.
  float overCounter = smoothstep(-0.14, -0.02, p.z - uBarLamps[0].z);
  return (1.0 - 0.72 * uSeated) * total * mix(smoothstep(1.12, 1.26, p.y), smoothstep(0.98, 1.05, p.y), overCounter);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec3 facingNormal() {
  vec3 n = normalize(vNormalW);
  return gl_FrontFacing ? n : -n;
}
`

/** Walls, floor, ceiling and doors: everything flooded with the room color. */
export const roomFragment = /* glsl */ `
${lighting}
uniform vec3 uRoomMin;
uniform vec3 uRoomMax;
/** 1 where a painting keeps the pendant lamp's light off the wall. */
uniform float uShadow;

float footprint(vec2 p, vec2 center, vec2 halfSize, float blur) {
  vec2 d = max(abs(p - center) - halfSize, 0.0);
  return 1.0 - smoothstep(0.0, blur, length(d));
}

// Light from a window that isn't there, bent as if the surface were water. q is measured from its middle.
float windowLight(vec2 q, vec2 size, float t) {
  q = mat2(0.94, -0.34, 0.34, 0.94) * q;
  q.x += 0.62 * sin(q.y * 2.7 + t) + 0.24 * sin(q.y * 6.6 - t * 1.6);
  q.y += 0.26 * sin(q.x * 2.1 + t * 0.8) + 0.07 * sin(q.x * 6.0 + t);

  vec2 pane = abs(fract(q / size * vec2(1.5, 1.0) + vec2(0.5, 0.0)) - 0.5);
  float glass = step(pane.x, 0.44) * step(pane.y, 0.39);
  vec2 outside = max(abs(q) - size, 0.0);
  float inside = step(length(outside), 0.0);
  float spill = 0.20 * exp(-3.0 * length(outside));
  return max(inside * mix(0.12, 1.0, glass), spill);
}

// The same light again, three times along the front of the counter, pressed flat to fit under the top.
float counterLight(vec2 p) {
  float t = uTime * 0.3;
  vec2 squash = vec2(1.25, 2.9);
  vec2 size = vec2(1.35, 0.95);
  float light = windowLight((p - vec2(-1.75, 0.56)) * squash, size, t + 1.7);
  light = max(light, windowLight((p - vec2(0.85, 0.52)) * squash, size, t + 4.4));
  light = max(light, windowLight((p - vec2(3.4, 0.56)) * squash, size, t + 8.3));
  // Shaded by the overhang above and fading out before the floor
  return light * smoothstep(0.02, 0.16, p.y) * smoothstep(1.0, 0.86, p.y);
}

// Three downlights washing the wall behind the hung guitars. p is (along the wall, height).
float wallWash(vec2 p) {
  float middle = 2.125;
  float across = p.x - (middle + 1.02 * clamp(floor((p.x - middle) / 1.02 + 0.5), -1.0, 1.0));
  float below = 3.5 - p.y;
  float cone = smoothstep(0.0, 0.16, 0.62 * sqrt(max(below, 0.0)) * 0.62 - abs(across));
  return cone * 0.75 * exp(-1.15 * max(below, 0.0)) * step(0.0, below);
}

void main() {
  // Flattened triangles can face either way.
  vec3 n = uShadow > 0.5 ? vNormalW : facingNormal();
  vec3 p = vPos;

  float tone = 0.62
    + 0.75 * (1.0 - uShadow) * lampAt(p, n, uPendant, 3.0)
    + 0.35 * lampAt(p, n, uFloorLamp, 1.7)
    + 0.55 * lampAt(p, n, uGuitarLamp, 1.5)
    + 0.4 * lampAt(p, n, uKitchenLamp, 1.5);
  float light = 0.0;
  float waves = 0.0;

  // Darken where surfaces of the room meet.
  vec3 edge = min(p - uRoomMin, uRoomMax - p) + step(0.5, abs(n)) * 9.0;
  tone *= mix(0.58, 1.0, smoothstep(0.0, 1.0, min(edge.x, min(edge.y, edge.z))));

  // The lamps stand right by the last wall. Level off before full brightness, or the dots merge into one flat color.
  if (n.x < -0.5 && p.x > uRoomMax.x - 0.1 && tone > 0.5) tone = 0.5 + 0.4 * (1.0 - exp((0.5 - tone) / 0.4));

  if (n.y > 0.5 && p.y < 0.05) {
    tone = tone * 0.62 + (valueNoise(p.xz * 26.0) - 0.5) * 0.16;
    float shade = footprint(p.xz, vec2(1.55, -3.55), vec2(1.7, 0.35), 0.75);
    shade = max(shade, footprint(p.xz, vec2(-0.75, -2.05), vec2(0.12), 0.6));
    shade = max(shade, footprint(p.xz, vec2(3.7, -2.4), vec2(0.1), 0.5));
    // Guitar stands and amp, then the counter and stools
    shade = max(shade, footprint(p.xz, vec2(-3.7, 2.2), vec2(0.1, 0.65), 0.5));
    shade = max(shade, footprint(p.xz, vec2(-3.85, 3.72), vec2(0.15, 0.3), 0.35));
    shade = max(shade, footprint(p.xz, vec2(1.0, 6.4), vec2(3.7, 0.3), 0.8));
    tone *= 1.0 - 0.8 * shade;
  } else if (n.y < -0.5 && p.y > uRoomMax.y - 0.05) {
    waves = windowLight(p.xz - vec2(1.35, -3.55), vec2(1.7, 1.25), uTime * 0.3);
    tone = tone * 1.05;
  } else if (n.x > 0.5 && p.x < uRoomMin.x + 0.05) {
    // Gaps between the wardrobe doors
    tone *= 0.5;
  } else if (n.x > 0.5 && p.x < uRoomMin.x + 0.25) {
    light = wallWash(p.zy);
  } else if (n.z < -0.5 && p.y < 1.0 && p.z > 6.0 && p.z < 6.4) {
    waves = counterLight(p.xy);
  }

  // The lamp gives the wall less light the farther along it is, but its shadows should still show there.
  tone *= 1.0 - 0.5 * uShadow;

  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), light, 0.0, waves);
}
`

/** Black-and-white furniture, cut out and pasted into the room. */
export const cutoutFragment = /* glsl */ `
${lighting}
uniform float uAlbedo;
uniform float uMetal;
/** How much light color to stipple on top, whatever the lamps are doing. */
uniform float uLit;

void main() {
  vec3 n = facingNormal();
  vec3 eye = normalize(cameraPosition - vPos);
  vec3 r = reflect(-eye, n);

  float tone = uAlbedo * (0.16
    + 1.55 * lampAt(vPos, n, uPendant, 2.6)
    + 0.70 * lampAt(vPos, n, uFloorLamp, 1.8)
    + 1.20 * lampAt(vPos, n, uGuitarLamp, 1.6)
    + 0.65 * lampAt(vPos, n, uKitchenLamp, 1.6)
    + 0.45 * max(dot(n, normalize(vec3(-0.4, 0.8, 0.5))), 0.0));
  tone += uAlbedo * 0.62 * uSeated * lampAt(vPos, n, cameraPosition + vec3(0.1, 0.35, 0.3), 1.1);
  float sheen = smoothstep(0.45, 1.0, sin(r.y * 5.0 + r.x * 3.2 + r.z * 1.7) * 0.5 + 0.5);
  tone = mix(tone, tone * 0.5 + sheen * 0.8, uMetal);
  tone = (tone - 0.45) * 1.35 + 0.45;
  float bar = barLight(vPos, n);
  tone += (0.25 + 1.4 * uAlbedo) * bar;

  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), max(uLit, min(0.85, bar * (0.6 + 1.1 * uAlbedo))), 1.0, 0.0);
}
`

/** Lampshades and bulbs: stippled with the light color. */
export const glowFragment = /* glsl */ `
${lighting}
uniform vec2 uGlow;
uniform float uPower;

void main() {
  float amount = mix(uGlow.x, uGlow.y, vUv.y) * uPower;
  gl_FragColor = vec4(0.75, amount, 0.0, 0.0);
}
`

/** The lit air under a bar lamp. It only adds light color to whatever is behind it; see beam in kit.ts. */
export const beamFragment = /* glsl */ `
${lighting}
uniform float uPower;

void main() {
  // vUv.y runs from the counter up to the lamp. Fading where the cone turns away softens its sides.
  float body = abs(dot(normalize(vNormalW), normalize(cameraPosition - vPos)));
  float amount = 0.21 * smoothstep(0.0, 0.7, body) * pow(vUv.y, 0.6);
  gl_FragColor = vec4(0.0, amount * uPower * (1.0 - 0.85 * uSeated), 0.0, 0.0);
}
`

/** The wall mirror doesn't show the room: a slow fall of water runs up it instead. */
export const mirrorFragment = /* glsl */ `
${lighting}
void main() {
  vec2 uv = vUv;
  uv.x += 0.018 * sin(uv.y * 9.0 + uTime * 0.6);

  float spread = mix(0.10, 0.46, smoothstep(0.0, 0.8, uv.y));
  float body = 1.0 - smoothstep(spread * 0.7, spread, abs(uv.x - 0.5));
  float strands = valueNoise(vec2((uv.x - 0.5) / spread * 9.0, uv.y * 3.0 - uTime * 0.5));
  float mist = valueNoise(uv * vec2(6.0, 9.0) - uTime * 0.15) * smoothstep(0.35, 0.0, uv.y);
  float tone = body * (0.18 + 1.05 * strands * strands) + mist * 0.55 + 0.06;

  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), 0.0, 1.0, 0.0);
}
`

/** Loose scraps on the ceiling: a melted mirror and blank paper. */
export const scrapFragment = /* glsl */ `
${lighting}
uniform float uMelt;

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float t = uTime * 0.35;
  float tone = 0.94 - 0.12 * step(0.86, fract(vUv.y * 7.0)) * step(abs(q.x), 0.7);

  if (uMelt > 0.5) {
    q.x += 0.26 * sin(q.y * 3.1 + t) + 0.08 * sin(q.y * 8.0 - t);
    q.y += 0.16 * sin(q.x * 3.6 + t * 0.7);
    if (max(abs(q.x) * 1.5, abs(q.y) * 1.25) > 1.0) discard;
    float swirl = q.x * 5.5 + 1.8 * sin(q.y * 4.0 + 2.2 * sin(q.x * 3.0 + t));
    tone = 0.52 + 0.55 * sin(swirl);
  }

  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), 0.0, 1.0, 0.0);
}
`

/**
 * A koi seen from above, as if whatever it swims along were the surface of its
 * pond. Drawn on a strip that koi.ts bends, so this only decides what each
 * point of a straight fish looks like. Lengths are in fish lengths.
 */
export const koiFragment = /* glsl */ `
${lighting}
uniform float uSeed;
uniform float uBeat;

// A paddle-shaped fin that hangs from root and swings to angle away from the tail. Returns 0 outside it.
float fin(vec2 p, vec2 root, float angle, vec2 size) {
  vec2 q = p - root;
  q = vec2(q.x * cos(angle) + q.y * sin(angle), q.y * cos(angle) - q.x * sin(angle));
  float along = q.x / size.x;
  if (along < 0.0 || along > 1.0) return 0.0;
  float edge = size.y * sqrt(along) * sqrt(1.0 - along * along * along) * 1.25;
  return abs(q.y) < edge ? 0.6 + 0.3 * sin(q.y / edge * 9.0) : 0.0;
}

void main() {
  float nose = 1.0 - vUv.x;
  float across = (vUv.y - 0.5) * 0.5;
  float side = abs(across);
  float left = sign(across);

  // Body: blunt head, widest a third of the way back, narrowing to the root of the tail
  float b = clamp(nose / 0.78, 0.0, 1.0);
  float width = 0.092 * pow(max(sin(3.14159 * pow(b, 0.62)), 0.0), 0.75);
  width = max(width, 0.017 * step(0.3, nose) * step(nose, 0.8));

  // Tail: a soft fan that spreads and closes with each stroke, with a notch in the end
  float t = clamp((nose - 0.74) / 0.26, 0.0, 1.0);
  float fan = nose > 0.74 ? 0.017 + (0.085 + 0.018 * sin(uBeat * 2.0)) * pow(t, 0.8) : 0.0;
  float notch = 0.87 + 0.13 * smoothstep(0.0, 0.075, side);
  bool onTail = side < fan && nose < notch;

  // Side fins row gently, a little out of step with each other
  vec2 p = vec2(nose, side);
  float row = sin(uBeat * 0.5 + left * 0.7);
  float fins = fin(p, vec2(0.23, 0.065), 0.85 + 0.38 * row, vec2(0.19, 0.05));
  fins = max(fins, fin(p, vec2(0.5, 0.05), 0.55 + 0.2 * row, vec2(0.1, 0.028)));

  bool onBody = side < width;
  if (!onBody && !onTail && fins == 0.0) discard;

  float tone = fins;
  if (onTail) tone = 0.66 + 0.26 * sin(across / fan * 11.0);
  if (onBody) {
    float patches = smoothstep(0.50, 0.56, valueNoise(vec2(vUv.x * 7.0 + 3.0 + uSeed * 17.0, across * 10.4 + 1.0 + uSeed * 5.0)));
    tone = 1.0 - 0.92 * patches;
    // Rounded: darker toward the edges, with a fin along the ridge of the back
    tone *= 1.0 - 0.42 * smoothstep(0.45, 1.0, side / width);
    float ridge = step(0.3, nose) * step(nose, 0.56) * step(side, 0.007);
    tone = mix(tone, 0.45, ridge);
    float eye = step(length(vec2(nose - 0.075, side - 0.047)), 0.013);
    tone = mix(tone, 0.0, eye);
  }

  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), 0.0, 1.0, 0.0);
}
`

export const quadVertex = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const compositeFragment = /* glsl */ `
uniform sampler2D uRoom;
uniform sampler2D uNoise;
uniform vec3 uRoomColor;
uniform vec3 uLightColor;
uniform vec3 uWavesColor;
uniform float uNoiseSize;
/** The left, top, right and bottom of the text on the last wall, in CSS pixels from the top left, and how much to darken the room behind it. */
uniform vec4 uTextBox;
uniform float uTextShade;
uniform vec2 uCanvasSize;
varying vec2 vUv;

const vec3 INK = vec3(0.039, 0.039, 0.047);

float threshold(vec2 offset) {
  return (texture2D(uNoise, (gl_FragCoord.xy + offset) / uNoiseSize).r * 255.0 + 0.5) / 256.0;
}

// Snap a tone to one of a few steps, choosing between neighbors by the noise.
float dither(float tone, float steps, float noise) {
  return min(floor(clamp(tone, 0.0, 1.0) * steps + noise), steps) / steps;
}

void main() {
  vec4 room = texture2D(uRoom, vUv);
  float noise = threshold(vec2(0.0));

  // Darkest right behind the text, gone 80 pixels away from it.
  vec2 spot = vec2(vUv.x, 1.0 - vUv.y) * uCanvasSize;
  vec2 outside = max(max(uTextBox.xy - spot, spot - uTextBox.zw), 0.0);
  float behindText = 1.0 - smoothstep(0.0, 80.0, length(outside));
  float tone = room.r * (1.0 - uTextShade * behindText);
  // White words are hardest to read over the bright colors, so those fade out completely.
  vec2 bright = room.ga * (1.0 - min(1.0, uTextShade * 2.0) * behindText);
  float brightNoise = threshold(vec2(23.0, 41.0));
  vec3 flooded = mix(INK, uRoomColor, dither(tone, 3.0, noise));
  vec3 cutout = mix(INK, vec3(1.0), dither(tone, 4.0, noise));
  vec3 color = mix(flooded, cutout, step(0.5, room.b));
  color = mix(color, uLightColor, step(brightNoise, bright.x));
  color = mix(color, uWavesColor, step(brightNoise, bright.y));

  gl_FragColor = vec4(color, 1.0);
}
`
