import { DataTexture, RedFormat, TextureLoader, UnsignedByteType } from 'three'
import armsOutstretched from '../images/arms-outstretched.png'
import headphones from '../images/headphones.png'
import upsideDown from '../images/upside-down.png'

/*
 * What is painted inside each frame on the last wall. Like everything else in
 * the room these write meaning, not color: see the top of shaders.ts.
 */

/** Shared by every picture. A picture fills in `paint`, where p is in meters from the middle of the frame. */
const picture = (paint: string) => /* glsl */ `
uniform float uTime;
/** Width and height of the picture, in meters. */
uniform vec2 uSize;
uniform sampler2D uImage;
varying vec2 vUv;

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

float cloudNoise(vec2 p) {
  return 0.55 * valueNoise(p) + 0.3 * valueNoise(p * 2.1 + 7.0) + 0.15 * valueNoise(p * 4.3 + 3.0);
}

${paint}

void main() {
  float tone = 0.0;
  float light = 0.0;
  float waves = 0.0;
  paint((vUv - 0.5) * uSize, tone, light, waves);
  gl_FragColor = vec4(clamp(tone, 0.0, 1.0), clamp(light, 0.0, 1.0), 1.0, clamp(waves, 0.0, 1.0));
}
`

/** Moves: a low moon over open water, with its light breaking up on the swell. */
export const seaPicture = picture(/* glsl */ `
const float HORIZON = -0.06;
const vec2 MOON = vec2(0.3, 0.24);

void paint(vec2 p, inout float tone, inout float light, inout float waves) {
  if (p.y > HORIZON) {
    float up = p.y - HORIZON;
    float clouds = cloudNoise(vec2(p.x * 2.4 - uTime * 0.05, up * 8.0));
    clouds = smoothstep(0.42, 0.78, clouds);
    float away = length(p - MOON);
    float halo = exp(-4.5 * away);
    tone = 0.1 + 0.45 * halo + clouds * (0.22 + 0.5 * halo);
    light = step(away, 0.125) * (1.0 - 0.75 * clouds * step(p.y, MOON.y));
    return;
  }
  // Rows of swell shrink toward the horizon.
  float depth = 0.16 / (HORIZON - p.y + 0.012);
  vec2 water = vec2(p.x * depth * 3.2, depth * 5.0 + uTime * 0.55);
  float swell = valueNoise(water) * 0.65 + valueNoise(water * vec2(2.3, 2.0) + uTime * 0.35) * 0.35;
  float crest = smoothstep(0.5, 0.78, swell);
  float path = exp(-pow((p.x - MOON.x) / (0.07 + 0.55 * (HORIZON - p.y)), 2.0));
  tone = 0.06 + 0.42 * crest + 0.16 * swell;
  light = path * smoothstep(0.42, 0.6, swell);
  waves = (1.0 - path) * 0.55 * crest * smoothstep(0.02, 0.3, HORIZON - p.y);
}
`)

/** Moves: a stack of waveforms, each one hiding the ones behind it. */
export const waveformPicture = picture(/* glsl */ `
const float ROWS = 9.0;

float trace(float x, float row) {
  float beat = 0.6 + 0.4 * sin(uTime * 1.7 + row * 1.3);
  float middle = exp(-pow((x - 0.07 * sin(row * 2.1 + uTime * 0.4)) / 0.17, 2.0));
  float ripple = valueNoise(vec2(x * 17.0 + row * 9.0, uTime * 1.5 + row * 3.7));
  float hum = 0.007 * sin(x * 60.0 + uTime * 5.0 + row);
  return middle * beat * (0.03 + 0.34 * ripple * ripple) + hum;
}

void paint(vec2 p, inout float tone, inout float light, inout float waves) {
  // From the front row to the back, stopping at the first one that covers this point.
  for (float row = 0.0; row < ROWS; row++) {
    float above = p.y - (-0.34 + row * 0.066) - trace(p.x, row);
    if (above > 0.009) continue;
    float line = step(-0.01, above) * step(abs(p.x), 0.4);
    float loud = step(0.045, trace(p.x, row));
    light = line * loud;
    waves = line * (1.0 - loud);
    return;
  }
}
`)

/** Moves: marbled ink that never settles. */
export const inkPicture = picture(/* glsl */ `
void paint(vec2 p, inout float tone, inout float light, inout float waves) {
  vec2 q = p * 3.4;
  float t = uTime * 0.28;
  q += 0.75 * vec2(sin(q.y * 1.7 + t), cos(q.x * 1.5 - t * 0.8));
  q += 0.4 * vec2(sin(q.y * 3.1 - t * 1.3), cos(q.x * 2.7 + t));
  float bands = q.x * 1.1 + q.y * 0.5 + 0.6 * valueNoise(q * 1.3 + t * 0.4);
  float band = fract(bands);
  float which = mod(floor(bands), 4.0);
  tone = 0.25 + 0.75 * smoothstep(0.0, 0.55, band) * step(band, 0.8);
  if (band > 0.8) tone = 0.0;
  if (which == 1.0) waves = step(band, 0.8);
  else if (which == 3.0) light = step(band, 0.8) * smoothstep(0.0, 0.5, band);
}
`)

/** Moves: pixel art of a cat on a windowsill, with the city behind it. */
export const catPicture = picture(/* glsl */ `
/** Size of one square of the pixel art, in meters. */
const float SQUARE = 0.034;
const vec2 CAT = vec2(16.0, 13.0);

void paint(vec2 p, inout float tone, inout float light, inout float waves) {
  // Squares count from the middle of the bottom edge.
  vec2 at = floor(vec2(p.x, p.y + uSize.y * 0.5) / SQUARE);

  // Dusk, in flat steps
  float up = at.y - 9.0;
  waves = up > 14.0 ? 0.3 : up > 9.0 ? 0.6 : 0.95;
  tone = 0.15;
  // The sun, going down behind the rooftops
  if (length(at - vec2(5.0, 20.0)) < 3.6) {
    waves = 0.0;
    light = 1.0;
  }
  // A cloud, one square at a time
  float drift = mod(at.x + floor(uTime * 0.8), 34.0) - 17.0;
  if ((at.y == 25.0 && abs(drift) < 5.0) || (at.y == 26.0 && abs(drift - 1.0) < 3.0)) {
    tone = 1.0;
    light = waves = 0.0;
  }

  // Rooftops, with lamps going on and off
  float house = floor(at.x / 5.0);
  float roof = 12.0 + floor(hash(vec2(house, 4.0)) * 8.0);
  if (at.y < roof) {
    vec2 pane = vec2(mod(at.x, 5.0), mod(at.y, 3.0));
    float lit = step(0.45, hash(vec2(at.x + floor(uTime * 0.35 + hash(at) * 9.0), at.y)));
    bool window = (pane.x == 1.0 || pane.x == 3.0) && pane.y == 1.0 && at.y < roof - 1.0;
    tone = 0.04;
    waves = 0.0;
    light = window ? lit : 0.0;
  }

  // The sill
  if (at.y < 5.0) {
    tone = at.y == 4.0 ? 1.0 : 0.6;
    light = waves = 0.0;
  }

  // The cat: its tail flicks between two poses, and now and then it blinks.
  vec2 cat = at - vec2(-7.0, 5.0);
  if (cat.x >= 0.0 && cat.x < CAT.x && cat.y >= 0.0 && cat.y < CAT.y) {
    float pose = step(0.0, sin(uTime * 2.2)) * step(-0.2, sin(uTime * 0.5));
    float ink = texture2D(uImage, vec2((cat.x + 0.5 + pose * CAT.x) / (CAT.x * 2.0), (cat.y + 0.5) / CAT.y)).r;
    if (ink > 0.1) {
      tone = ink > 0.9 ? 1.0 : 0.0;
      waves = 0.0;
      bool eye = ink > 0.4 && ink < 0.6;
      light = eye && fract(uTime * 0.23) > 0.05 ? 1.0 : 0.0;
    }
  }
}
`)

/** Still: a photo already split into the room's channels, with tone in red, light in green and waves in blue. */
export const photoPicture = picture(/* glsl */ `
void paint(vec2 p, inout float tone, inout float light, inout float waves) {
  vec3 photo = texture2D(uImage, vUv).rgb;
  tone = photo.r;
  light = photo.g;
  waves = photo.b;
}
`)

/** `#` is fur, `o` an eye, `x` an outline. The two poses only differ in the tail. */
const CAT_POSES = [
  [
    '.xx.....xx......',
    'x##x...x##x.....',
    'x###xxx###x.....',
    'x#########x.....',
    'x##o###o##x..xx.',
    'x##o#x#o##x.x##x',
    'x####x####x.x##x',
    '.x#######x...x#x',
    '.x########x..x#x',
    'x##########xx##x',
    'x#############x.',
    'x##x###x#####x..',
    '.xxxxxxxxxxxx...',
  ],
  [
    '.xx.....xx......',
    'x##x...x##x.....',
    'x###xxx###x.....',
    'x#########x.....',
    'x##o###o##x.....',
    'x##o#x#o##x.....',
    'x####x####x.....',
    '.x#######x...xx.',
    '.x########x.x##x',
    'x##########xx##x',
    'x#############x.',
    'x##x###x#####x..',
    '.xxxxxxxxxxxx...',
  ],
]

/** Both poses side by side, from the bottom row up, as textures are stored. */
export function catSprite() {
  const ink: Record<string, number> = { '#': 255, o: 128, x: 64 }
  const rows = CAT_POSES[0].map((row, y) => row + CAT_POSES[1][y]).reverse()
  const pixels = Uint8Array.from(rows.join(''), (letter) => ink[letter] ?? 0)
  const sprite = new DataTexture(pixels, rows[0].length, rows.length, RedFormat, UnsignedByteType)
  // Rows are 32 bytes, so they happen to line up with the 4-byte rows WebGL expects.
  sprite.needsUpdate = true
  return sprite
}

/** Smiski figures, from photos Long supplied. */
export const loadHeadphones = () => new TextureLoader().load(headphones)
export const loadUpsideDown = () => new TextureLoader().load(upsideDown)
/** A still from an anime, supplied by Long. */
export const loadArmsOutstretched = () => new TextureLoader().load(armsOutstretched)
