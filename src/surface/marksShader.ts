import { BENT } from '../effects/bulge'
import type { InkKind } from './marks'
import { SPECKS, SURFACE_HEAD } from './shader'
import { LIGHT } from './surface'

/**
 * How much small type there is round a place, 0 to 1. Small type changes within a stroke's width wherever one looks in
 * it; a large letter does so at its edge alone, which a few of these places meet and not most of them.
 */
const SMALL_TYPE = `
/** The boxes of the page's own small text, softened; only there when uReads says so. */
uniform sampler2D uBlur;
uniform vec2 uReads;
float reads(vec2 q) { return uReads.x < 0.5 ? 0.0 : smoothstep(0.04, 0.4, textureLod(uBlur, clamp(q / sheet, 0.0, 1.0), 0.0).y); }

float smallType(vec2 q, float reach) {
  float found = 0.0;
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 2.3999632;
    vec2 at = q + reach * sqrt((float(i) + 0.5) / 12.0) * vec2(1.3 * cos(turn), 0.7 * sin(turn));
    found += smoothstep(0.10, 0.28, distance(picture(at, 0.8), picture(at, 9.0)));
  }
  return smoothstep(0.34, 0.62, found / 12.0);
}
`

const INK_HEAD = `${SURFACE_HEAD}
/** How much stays bare, how far it keeps off small type, seed. */
uniform vec3 uLaid;
/** The colour of a place without ink. */
uniform vec3 uBare;
${SMALL_TYPE}
uniform sampler2D uMask;
${BENT}
/** Whether something lies here, which the page's ink is not on. */
float lies(vec2 q) { return uReads.x < 0.5 ? 0.0 : textureLod(uMask, bent(q * unit) / uPage, 0.0).g; }
float kept(vec2 q) { return (1.0 - lies(q)) * (1.0 - uLaid.y * max(reads(q + 6.0 * vec2(noise(q, 9.0, 71), noise(q, 9.0, 72))), smallType(q, 22.0))); }
`

/** Ink rolled on by hand: the laps of the roller, bands where it ran short, and a salt of places it did not touch. */
const ROLLED = `${INK_HEAD}
float tack(vec2 q) { return max(0.0, noise(q, 3.0, 11) + 0.5 * noise(q, 1.5, 12)); }

void main() {
  vec2 q = start(uLaid);
  float amount = uLaid.x;
  // The roller went down the sheet in laps, none quite straight, each with its own load of ink.
  const float LAP = 215.0;
  float x = q.x + 10.0 * noise(vec2(3.0, q.y), 380.0, 1) + LAP * hash(ivec2(0), 2).x;
  int lap = int(floor(x / LAP));
  float edge = abs(fract(x / LAP + 0.5) - 0.5) * LAP;
  vec3 load = hash(ivec2(lap, 7), 3);
  float down = q.y / sheet.y;
  float dry = mix(-0.15, 0.62, load.x) * smoothstep(0.05, 1.0, load.y < 0.5 ? down : 1.0 - down);
  // Where two laps meet there is more ink.
  dry -= 0.5 * exp(-edge * edge / 16.0) * (0.5 + 0.5 * noise(vec2(q.x, q.y / 30.0), 7.0, 4));
  dry += 0.30 * cloud(q, 200.0, 20) + 0.15 * noise(vec2(q.x, q.y / 80.0), 4.0, 24);
  float salt = 0.62 * cloud(q, 2.5, 28) + 0.50 * cloud(q, 8.5, 32);
  float bare = smoothstep(1.05, 1.45, salt + 1.25 * dry + 0.55 * (amount - 1.0)) * smoothstep(0.0, 0.35, amount) * kept(q);
  // Tacky ink pulls up into a fine skin, which the lamp shows.
  float skin = tack(q + vec2(0.7)) - tack(q - vec2(0.7));
  float shade = 1.0 + min(amount, 1.0) * (0.055 * skin + 0.030 * cloud(q, 75.0, 36) - 0.05 * clamp(dry, -1.0, 1.0));
  color = vec4(clamp(mix(picture(q, 0.0) * shade, uBare, 0.95 * bare), 0.0, 1.0), 1.0);
}`

/** The page brushed on with a wide brush, stroke under stroke: bristles, strokes that run dry, ends that miss the margin. */
const BRUSHED = `${INK_HEAD}
/** The bristles at a place across the stroke: they run along it and hardly change. */
float bristles(vec2 at, int salt) { return 0.72 * noise(vec2(at.x / 260.0, at.y), 2.1, salt) + 0.70 * noise(vec2(at.x / 90.0, at.y), 8.0, salt + 1); }

void main() {
  vec2 q = start(uLaid);
  float amount = uLaid.x;
  float margin = 26.0 * amount;
  float rows = max(3.0, floor(sheet.y / 165.0 + 0.5));
  float high = (sheet.y - 2.0 * margin) / rows;
  int here = int(floor((q.y - margin) / high));
  float cover = 0.0;
  float ridge = 0.0;
  // Each stroke laps over the one above it.
  for (int k = here - 1; k <= here + 1; k++) {
    if (k < 0 || k >= int(rows)) continue;
    vec3 a = hash(ivec2(k, 3), 1);
    vec3 b = hash(ivec2(k, 5), 2);
    bool back = k % 2 == 1;
    float along = back ? sheet.x - q.x : q.x;
    float across = q.y - margin - (float(k) + 0.5) * high - 0.024 * (a.x - 0.5) * (q.x - 0.5 * sheet.x) - 11.0 * noise(vec2(q.x, float(k) * 900.0), 330.0, 40);
    float hair = bristles(vec2(along, across), 50 + 4 * k);
    float from = amount * (20.0 + 34.0 * a.y + 13.0 * hair);
    float to = sheet.x - amount * (14.0 + 48.0 * a.z + 36.0 * max(hair, -0.5));
    float half_ = 0.66 * high;
    float body = smoothstep(-5.0, 5.0, along - from) * smoothstep(-14.0, 28.0, to - along) * smoothstep(0.0, 9.0, half_ - abs(across) + 7.0 * hair);
    // The brush empties as it goes, and a stroke is thin along its sides.
    float dry = (0.55 + 0.9 * b.x) * smoothstep(0.45, 1.05, along / sheet.x) + 0.8 * smoothstep(0.6 * half_, half_, abs(across));
    float tooth = 0.75 * cloud(q, 2.3, 60) + 0.35 * noise(vec2(q.x / 9.0, q.y), 1.9, 64);
    float ink = body * mix(1.0, smoothstep(-0.35, 0.45, 2.1 - 1.55 * dry - 0.62 * hair - 0.45 * tooth), min(1.0, amount));
    if (amount > 1.0) ink *= smoothstep(-0.4, 0.5, 2.3 - amount * (0.55 + dry) - 0.6 * hair - 0.45 * tooth);
    if (ink > 0.5) ridge = bristles(vec2(along, across - 0.8), 50 + 4 * k) - bristles(vec2(along, across + 0.8), 50 + 4 * k);
    cover = max(cover, ink);
  }
  // What small text needs is a dab of the same brush, so its ends are bristles and no box.
  float ends = 46.0 * max(0.0, 0.35 + bristles(q, 90));
  float dab = max(reads(q - vec2(ends, 0.0)), reads(q + vec2(ends, 0.0)));
  float bare = (1.0 - cover) * min(1.0, amount * 4.0) * kept(q) * (1.0 - uLaid.y * dab);
  vec3 seen = picture(q, 0.0) * (1.0 + 0.10 * min(amount, 1.4) * ridge);
  color = vec4(clamp(mix(seen, uBare, bare), 0.0, 1.0), 1.0);
}`

export const INK_FRAGMENTS: Record<InkKind, string> = { rolled: ROLLED, brushed: BRUSHED }

/** An old slide: light that leaked in at an edge, dust and hairs in the gate, scratches along the run, silver grain. */
export const SLIDE_FRAGMENT = `${SURFACE_HEAD}
/** Leak, dust, seed. */
uniform vec3 uSlide;
/** Age. */
uniform vec2 uAge;

${SPECKS}

/** Hairs: thin arcs of every length, at most one from a cell. */
float hairs(vec2 q, float share) {
  const float CELL = 230.0;
  ivec2 c = ivec2(floor(q / CELL));
  float found = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 cell = c + ivec2(i, j);
    vec3 a = hash(cell, 90);
    if (a.z > share) continue;
    vec3 b = hash(cell, 91);
    float radius = mix(16.0, 95.0, b.x * b.x);
    float turn = 6.2831853 * b.y;
    float reach = min(1.5, mix(18.0, 62.0, b.z) / radius);
    vec2 dir = vec2(cos(turn), sin(turn));
    vec2 off = q - (vec2(cell) + a.xy) * CELL + dir * radius + 2.2 * vec2(noise(q, 26.0, 92), noise(q, 26.0, 93));
    float bend = acos(clamp(dot(normalize(off + 1e-4), dir), -1.0, 1.0));
    found = max(found, (1.0 - smoothstep(0.35, 1.0, abs(length(off) - radius))) * (1.0 - smoothstep(reach * 0.8, reach, bend)));
  }
  return found;
}

float scratches(vec2 q, float share) {
  float found = 0.0;
  for (int i = -1; i <= 1; i++) {
    ivec2 cell = ivec2(int(floor(q.x / 62.0)) + i, 0);
    vec3 a = hash(cell, 94);
    if (a.x > share) continue;
    float x = (float(cell.x) + a.y) * 62.0 + 2.0 * sin(q.y / 450.0 + 6.0 * a.z);
    float there = smoothstep(-0.3, 0.9, noise(vec2(float(cell.x) * 700.0, q.y), 210.0, 95)) * smoothstep(-0.9, 0.6, noise(vec2(float(cell.x) * 90.0, q.y), 9.0, 96));
    found = max(found, (1.0 - smoothstep(0.25, 0.8, abs(q.x - x))) * there * mix(0.25, 0.8, a.z));
  }
  return found;
}

void main() {
  vec2 q = start(uSlide);
  float leak = uSlide.x;
  float dust = uSlide.y;
  float age = uAge.x;
  vec2 uv = q / sheet;
  vec3 seen = picture(q, 0.0);
  // Bright places glow red into what is beside them, as light comes back off the base.
  float glow = smoothstep(0.55, 1.0, grey(picture(q, 26.0)));
  seen = 1.0 - (1.0 - seen) * (1.0 - age * glow * vec3(0.16, 0.055, 0.015));
  // The dyes have faded: the darks are lifted and blue goes first.
  seen = mix(seen, pow(seen, vec3(1.05)) * vec3(1.0, 0.965, 0.90) + vec3(0.034, 0.029, 0.052), min(age, 1.6));
  // Two leaks, from sides the seed picks.
  vec3 side = hash(ivec2(1), 97);
  float across = side.x < 0.5 ? uv.x : 1.0 - uv.x;
  float down = side.y < 0.5 ? uv.y : 1.0 - uv.y;
  float wander = 0.07 * noise(q, 520.0, 98);
  float one = exp(-max(across + wander - 0.10 * sin(down * 3.0 + 0.6), 0.0) / 0.13) * smoothstep(-0.15, 0.5, down) * (1.0 - 0.5 * smoothstep(0.75, 1.15, down));
  float two = exp(-max(1.0 - across + 0.5 * wander + 0.8 * down, 0.0) / 0.10);
  vec3 light = vec3(0.0);
  light += vec3(1.15 * pow(one, 0.55), 0.55 * pow(one, 1.1), 0.16 * pow(one, 2.1));
  light += vec3(1.15 * pow(two, 0.55), 0.55 * pow(two, 1.1), 0.16 * pow(two, 2.1));
  seen = 1.0 - (1.0 - clamp(seen, 0.0, 1.0)) * exp(-1.2 * leak * light);
  float bits = max(specks(q, 34.0, min(0.9, 0.34 * dust), 0.35, 2.3, 80), 0.8 * specks(q, 11.0, 0.05 * dust, 0.25, 0.65, 84));
  bits = max(bits, max(hairs(q, 0.30 * dust), 0.9 * scratches(q, 0.26 * dust)));
  seen = mix(seen, vec3(0.97, 0.96, 0.92), 0.88 * bits);
  // Grain shows most in the middle tones.
  float tone = grey(seen);
  vec3 grain = 0.050 * vec3(noise(q, 1.0, 86) + 0.6 * noise(q, 2.1, 87)) + 0.026 * vec3(noise(q, 1.3, 88), noise(q, 1.3, 89), noise(q, 1.3, 99));
  seen += age * grain * (0.35 + 2.4 * tone * (1.0 - tone));
  seen *= 1.0 - 0.5 * min(age, 1.6) * smoothstep(0.42, 0.85, length(uv - 0.5));
  color = vec4(clamp(seen, 0.0, 1.0), 1.0);
}`

/**
 * Water standing on the page. Every drop is a lens: the page shows through it bent, the lamp stands small near its upper
 * edge and what light goes through gathers at the lower one, where its shade begins.
 */
export const DROPS_FRAGMENT = `${SURFACE_HEAD}
/** How many, how large, seed. */
uniform vec3 uDrops;
/** How far they keep off small type. */
uniform vec2 uClear;
${SMALL_TYPE}
const vec2 LAMP = vec2(${Math.cos(LIGHT).toFixed(6)}, ${Math.sin(LIGHT).toFixed(6)});

/** Whether a circle touches small text. */
float touches(vec2 centre, float radius) {
  float found = reads(centre);
  for (int i = 0; i < 8; i++) {
    float turn = 0.7853982 * float(i);
    found = max(found, reads(centre + radius * vec2(cos(turn), sin(turn))));
  }
  return found;
}

/** The drop at a place among those of one size, at most one in a cell: how far inside it, and its radius. */
vec2 among(vec2 q, float cell, float share, float least, float most, float turn, int salt, vec2 found) {
  cell *= uDrops.y;
  mat2 way = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec2 at = way * q;
  ivec2 c = ivec2(floor(at / cell));
  vec3 a = hash(c, salt);
  if (a.x > share * uDrops.x) return found;
  vec3 b = hash(c, salt + 1);
  float radius = uDrops.y * mix(least, most, b.x * b.x);
  vec2 centre = (vec2(c) + 0.5) * cell + (a.yz - 0.5) * (cell - 2.2 * radius);
  vec2 off = at - centre;
  float far = length(off);
  if (far > 1.8 * radius + 8.0) return found;
  // It draws in rather than vanish, so that it does not blink when the page moves under it.
  if (uClear.x > 0.0) {
    vec2 there = centre * way;
    float room = mix(1.0, 0.45 * (1.0 - touches(there, 0.5 * radius)), touches(there, 1.1 * radius));
    radius *= 1.0 - uClear.x * (1.0 - room * (1.0 - smallType(there, max(radius, 9.0))));
  }
  if (radius < 1.6) return found;
  float round = atan(off.y, off.x);
  float wob = least > 8.0 ? 0.055 : 0.025;
  radius *= 1.0 + wob * (cos(2.0 * round + 6.28 * b.y) + 0.7 * cos(3.0 * round + 6.28 * b.z) + 0.3 * cos(4.0 * round + 9.0 * b.y));
  float inside = radius - far;
  // Two that touch are one drop, the larger.
  return inside > found.x ? vec2(inside, radius) : found;
}

vec2 drop(vec2 q) {
  vec2 found = vec2(-99.0, 1.0);
  found = among(q, 168.0, 0.30, 30.0, 60.0, 0.3, 10, found);
  found = among(q, 84.0, 0.36, 12.0, 30.0, 1.1, 20, found);
  found = among(q, 41.0, 0.46, 5.0, 13.0, 0.7, 30, found);
  if (found.x > -2.0) return found;
  found = among(q, 21.0, 0.30, 2.2, 6.0, 1.9, 40, found);
  return found;
}

float height(vec2 q) {
  vec2 d = drop(q);
  if (d.x <= 0.0) return 0.0;
  return 0.5 * d.y * sqrt(max(0.0, 1.0 - pow(1.0 - d.x / d.y, 2.6)));
}

void main() {
  vec2 q = start(uDrops);
  float fine = max(0.75, 0.5 * uPage.x / uSize.x / unit);
  float cover = smoothstep(-0.5 * fine, 0.9 * fine, drop(q).x);
  float shade = 0.0;
  if (cover < 1.0) {
    // A small drop stands low, so its shade stays under it.
    vec2 far = drop(q + 8.0 * LAMP);
    vec2 close = drop(q + 2.6 * LAMP);
    shade = 0.34 * smoothstep(-7.0, 3.0, far.x) * smoothstep(7.0, 20.0, far.y) + 0.26 * smoothstep(-2.0, 1.0, close.x) * smoothstep(2.5, 7.0, close.y);
  }
  vec3 done = picture(q, 0.0) * (1.0 - shade);
  if (cover > 0.0) {
    vec2 lean = vec2(height(q + vec2(fine, 0.0)) - height(q - vec2(fine, 0.0)), height(q + vec2(0.0, fine)) - height(q - vec2(0.0, fine))) / (2.0 * fine);
    lean *= min(1.0, 2.4 / max(length(lean), 1e-4));
    float up = height(q);
    vec3 normal = normalize(vec3(-lean, 1.0));
    vec2 bent = lean * sqrt(up + 1.0) * 3.0;
    vec3 through = vec3(picture(q + bent, 0.0).r, picture(q + 1.04 * bent, 0.0).g, picture(q + 1.08 * bent, 0.0).b);
    float away = -dot(normal.xy, LAMP);
    through *= 1.0 - 0.36 * clamp(-away, 0.0, 1.0);
    through = 1.0 - (1.0 - through) * (1.0 - 0.50 * pow(clamp(away, 0.0, 1.0), 1.5));
    through *= 1.0 - 0.26 * smoothstep(0.45, 0.72, 1.0 - normal.z);
    float lamp = dot(normal, normalize(vec3(LAMP * 0.78, 0.62)));
    through = 1.0 - (1.0 - through) * (1.0 - 0.95 * smoothstep(0.966, 0.99, lamp));
    done = mix(done, through, cover);
  }
  color = vec4(clamp(done, 0.0, 1.0), 1.0);
}`
