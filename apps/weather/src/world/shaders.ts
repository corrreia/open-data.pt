/**
 * What the world is drawn with. Colours are worked in the screen's own space and may go past one:
 * the sun, lightning and city lights are brighter than white, and the lens makes them glow.
 */

import { TALLER } from "../terrain/geometry.ts";
import { LAND_LEVEL, ROAD_KM } from "../terrain/tiles.ts";

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** Smooth noise, read from a small picture of it: a phone samples a texture far faster than it can work this out. */
uniform sampler2D uNoise;
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return textureLod(uNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;
}
float fbm(vec2 p) {
  float sum = 0., share = .5;
  for (int i = 0; i < 4; i++) { sum += share * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; share *= .5; }
  return sum;
}
`;

/** The sky's colour in any direction, which the sea mirrors and the distance fades into. */
const SKY = /* glsl */ `
uniform vec3 uZenith, uMiddle, uHorizon, uGlow, uSunColour, uAmbient;
uniform vec3 uSun, uMoon, uKey;
uniform float uCover, uNight, uFlash, uTime, uGloom;
uniform vec2 uWind;
vec3 air(vec3 dir) {
  float up = max(dir.y, 0.);
  vec3 colour = mix(uHorizon, uMiddle, 1. - exp(-up * 6.5));
  colour = mix(colour, uZenith, smoothstep(.12, .8, up));
  float toward = max(dot(dir, uSun) * .5 + .5, 0.);
  float open = 1. - uCover * .75;
  colour += uGlow * (pow(toward, 9.) * .75 * exp(-up * 3.6) + pow(toward, 60.) * .55) * open;
  return colour + vec3(.42, .46, .7) * uFlash * (.2 + .5 * exp(-up * 3.));
}
`;

/** What distance does: everything ends in the colour of the horizon behind it. */
const HAZE = /* glsl */ `
uniform float uHaze;
vec3 haze(vec3 colour, vec3 from, vec3 at) {
  vec3 way = at - from;
  float far = length(way);
  vec3 dir = way / max(far, .001);
  float thick = 1. - exp(-pow(far * uHaze, 1.35));
  return mix(colour, air(normalize(vec3(dir.x, max(dir.y, .012), dir.z))), thick);
}
`;

export const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }
`;

export const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform mat4 uUnproject;
uniform vec3 uEye;
uniform float uStarTurn;
${NOISE}${SKY}
vec3 stars(vec3 dir) {
  // The sky turns about the pole, fifteen degrees an hour.
  float c = cos(uStarTurn), s = sin(uStarTurn);
  vec3 pole = vec3(0., .636, -.771);
  dir = dir * c + cross(pole, dir) * s + pole * dot(pole, dir) * (1. - c);
  vec3 sum = vec3(0.);
  // On a cube's faces, where a cell is as wide as it is tall.
  vec3 size = abs(dir);
  vec2 at = size.x > size.y && size.x > size.z ? dir.yz / size.x + 3. * sign(dir.x) : size.y > size.z ? dir.xz / size.y + 9. * sign(dir.y) : dir.xy / size.z + 15. * sign(dir.z);
  for (int layer = 0; layer < 2; layer++) {
    float grain = layer == 0 ? 34. : 80.;
    vec2 cell = floor(at * grain), in_ = fract(at * grain) - .5;
    vec2 off = (hash2(cell + float(layer) * 71.) - .5) * .7;
    float seed = hash(cell * 1.7 + 9.);
    float bright = pow(seed, layer == 0 ? 26. : 11.) * (layer == 0 ? 2.6 : .7);
    float twinkle = .75 + .25 * sin(uTime * (2. + seed * 5.) + seed * 40.);
    sum += mix(vec3(.75, .85, 1.), vec3(1., .88, .72), hash(cell + 3.)) * bright * twinkle * smoothstep(layer == 0 ? .1 : .13, .0, length(in_ - off));
  }
  float band = abs(dot(dir, normalize(vec3(.55, .32, .77))));
  float milk = exp(-band * band * 16.) * (.35 + fbm(at * 5.) * 1.2);
  return sum * 1.5 + vec3(.13, .15, .24) * milk;
}
void main() {
  vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.);
  vec3 dir = normalize(far.xyz / far.w - uEye);
  vec3 colour = air(dir);
  float clear = 1. - smoothstep(.35, .95, uCover);
  float up = smoothstep(-.01, .12, dir.y);
  colour += stars(dir) * uNight * clear * up;
  // The sun: a disc far brighter than the screen, so that the lens has something to flare from.
  float s = dot(dir, uSun);
  float horizon = smoothstep(-.012, .004, dir.y);
  colour += uSunColour * (smoothstep(.99955, .9998, s) * 9. + pow(max(s, 0.), 900.) * 1.3) * horizon * (1. - smoothstep(.55, .95, uCover));
  // The moon: a ball lit by where the sun really is, which gives it its phase.
  vec3 side = normalize(cross(vec3(0, 1, 0), uMoon)), top = cross(uMoon, side);
  vec2 face = vec2(dot(dir, side), dot(dir, top)) / .0225;
  float edge = dot(face, face);
  float m = max(dot(dir, uMoon), 0.);
  if (edge < 1.1 && m > .9) {
    vec3 normal = normalize(side * face.x + top * face.y - uMoon * sqrt(max(1. - edge, 0.)));
    float lit = smoothstep(-.06, .22, dot(normal, uKey));
    float seas = .78 + .3 * smoothstep(.38, .62, fbm(face * 1.7 + 4.));
    float disc = smoothstep(1., .9, edge) * horizon * clear;
    colour = mix(colour, vec3(1.02, .99, .92) * seas * (lit * 1.25 + .02) + colour * .4, disc * (.25 + .75 * uNight));
  }
  colour += vec3(.55, .65, .9) * (pow(m, 260.) * .3 + pow(m, 30.) * .06) * uNight * clear * horizon;
  // High cloud, and in bad weather the lid: a flat layer seen from below, with the light coming through where it is thin.
  if (dir.y > .004) {
    vec2 at = dir.xz / (dir.y + .09);
    vec2 drift = uWind * uTime * .0045;
    float veil = smoothstep(.42, .95, fbm(vec2(at.x * .7, at.y * 1.7) + drift) * (.75 + uCover * .7)) * .5;
    float lid = smoothstep(.95 - uCover * .95, 1.35 - uCover * .8, fbm(at * .9 + drift * 1.7) + fbm(at * 2.6 - drift) * .4 + uCover * .15);
    float shade = fbm(at * 1.5 + drift * 1.7 + 7.);
    vec3 light = mix(uHorizon, uMiddle, .35) + uGlow * .22 * pow(max(s, 0.), 6.);
    vec3 heavy = mix(light * 1.06, light * (.34 + .3 * (1. - uGloom)), shade * (.55 + uGloom * .6));
    float fade = smoothstep(.0, .16, dir.y);
    colour = mix(colour, light * 1.1 + uSunColour * .08, veil * fade * (1. - uCover) * .8);
    colour = mix(colour, heavy + vec3(.6, .65, .95) * uFlash * (1. - shade) * .8, lid * fade * smoothstep(.3, .75, uCover));
  }
  gl_FragColor = vec4(colour, 1.);
}
`;

const LAND_LIGHT = /* glsl */ `
uniform vec3 uCastSide;
float cloudShadow(vec2 at) {
  return smoothstep(.62 - uCover * .3, .8 - uCover * .3, fbm(at * .055 + uWind * uTime * .012 + 11.)) * (1. - smoothstep(.7, 1., uCover));
}
`;

export const LAND_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal, vPaint;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.);
  vAt = at.xyz; vNormal = normal; vPaint = color;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

/** Reading the pictures of the ground: how a spot is found in them, and in the part of the masks' picture that is asked for. */
const PHOTOGRAPH = /* glsl */ `
uniform sampler2D uWhole, uWholeMasks;
uniform vec4 uWholeAt;
vec2 spotOf(vec2 at, vec4 frame) { return vec2(at.x - frame.x, frame.y + at.y) / frame.zw; }
/** The masks lie three to a row, and the last is four: each is read a little inside its edges, so that the next does not run in. */
vec2 third(vec2 spot, float which) { return vec2((clamp(spot.x, .006, .994) + which) / 3., spot.y); }
vec2 sixth(vec2 spot, vec2 which) { return (clamp(spot, .01, .99) + which) / vec2(6., 2.); }
`;

export const LAND_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vAt, vNormal, vPaint;
uniform vec3 uEye;
uniform float uPainted, uMap, uRise, uDry, uWet, uSnow, uForeign, uSnowLine, uPhotographed, uTileIn, uLit;
uniform sampler2D uTile, uTileMasks;
uniform vec4 uTileAt;
${NOISE}${SKY}${HAZE}${LAND_LIGHT}${PHOTOGRAPH}
/** What is known of a spot: its colour, and then what stands on it. */
struct Spot { vec3 colour; float cover, road, woods, relief, busy; };
Spot look(sampler2D photo, sampler2D masks, vec2 spot) {
  Spot found;
  found.colour = texture2D(photo, spot).rgb;
  found.cover = texture2D(masks, third(spot, 0.)).r;
  found.road = texture2D(masks, third(spot, 1.)).r;
  found.woods = texture2D(masks, sixth(spot, vec2(4., 0.))).r;
  found.relief = texture2D(masks, sixth(spot, vec2(5., 0.))).r;
  found.busy = texture2D(masks, sixth(spot, vec2(4., 1.))).r;
  return found;
}
Spot blend(Spot a, Spot b, float share) {
  return Spot(mix(a.colour, b.colour, share), mix(a.cover, b.cover, share), mix(a.road, b.road, share), mix(a.woods, b.woods, share), mix(a.relief, b.relief, share), mix(a.busy, b.busy, share));
}
/** The country's colours where there is no photograph: Atlantic green to the north and west, straw and cork oak to the south, heather and granite on the heights. */
vec3 imagined(vec2 at, float metres, vec3 normal, float broad, float fine, float grain, float pixel) {
  float moist = clamp(.52 - at.y * .0026 - at.x * .0018 + (broad - .5) * .7, 0., 1.);
  vec3 grass = mix(mix(vec3(.46, .47, .25), vec3(.24, .37, .2), moist), mix(vec3(.72, .59, .33), vec3(.36, .42, .22), moist), uDry);
  vec3 wood = mix(vec3(.2, .27, .15), vec3(.09, .19, .12), moist);
  vec3 ground = mix(grass, wood, smoothstep(.42, .62, fine * .6 + broad * .45));
  float tilled = hash(floor(at * 1.15 + broad * 2.)) * (1. - smoothstep(.15, .6, pixel));
  ground = mix(ground, mix(vec3(.55, .47, .28), vec3(.36, .46, .22), hash(floor(at * 1.15 + broad * 2.) + 5.)), step(.62, tilled) * .5 * (1. - smoothstep(150., 420., metres)));
  ground = mix(ground, mix(vec3(.38, .33, .29), vec3(.47, .44, .4), grain), smoothstep(650., 1500., metres + (fine - .5) * 700.) * .85);
  ground = mix(ground, vec3(.44, .42, .39), smoothstep(.93, .72, normal.y) * .6);
  ground = mix(ground, vec3(.74, .68, .52), smoothstep(14., 2., metres) * .4);
  return ground * (.8 + grain * .42);
}
void main() {
  vec3 way = vAt - uEye;
  float far = length(way);
  float metres = vAt.y / ${TALLER.toFixed(1)} * 1000.;
  vec2 at = vAt.xz;
  vec3 normal = normalize(vNormal);
  // Detail finer than a pixel is only noise: it settles to its average before it gets there.
  float pixel = length(fwidth(at)) * .7;
  float fine = fbm(at * 1.7 + 3.), grain = fbm(at * 7.);
  fine = mix(fine, .47, smoothstep(.25, 1.1, pixel)); grain = mix(grain, .47, smoothstep(.05, .22, pixel));
  vec3 ground, night = vec3(0.);
  float water = 0.;
  if (uPhotographed > .5) {
    Spot spot = look(uWhole, uWholeMasks, spotOf(at, uWholeAt));
    if (uTileIn > 0.) spot = blend(spot, look(uTile, uTileMasks, spotOf(at, uTileAt)), uTileIn);
    // A satellite's picture is dark and flat beside what the eye sees of the same land.
    ground = max(spot.colour, 0.) * 1.3;
    // What is built is white in it, and would burn out in the sun.
    ground = ground / (1. + max(dot(ground, vec3(.33)) - .35, 0.) * .9);
    ground = mix(vec3(dot(ground, vec3(.3, .55, .15))), ground, 1.18) * vec3(1.04, 1., .93);
    water = smoothstep(.75, .3, spot.cover / LAND_LEVEL);
    // Where an estuary is within the country's outline, the sea is let through.
    if (metres < 14. && spot.cover / LAND_LEVEL < .5) discard;
    float built = clamp((spot.cover - LAND_LEVEL) / (1. - LAND_LEVEL), 0., 1.);
    // Closer than the picture is sharp: tufts, stones and gardens.
    ground *= mix(1., .74 + grain * .56, .8 * (1. - water));
    // Fine slopes, from how the relief map shades them.
    float lean = (spot.relief - .5) * 2. * (1. - smoothstep(.3, 1.4, pixel));
    normal = normalize(normal + vec3(-1., 0., -1.) * lean * .75);
    ground *= 1. + lean * .3;
    // The roads: how far a spot is from the nearest one's edge, and which carry the traffic.
    float edge = ROAD_OUT - spot.road * (ROAD_IN + ROAD_OUT);
    float busyEdge = ROAD_OUT - spot.busy * (ROAD_IN + ROAD_OUT);
    float main_ = 1. - smoothstep(.02, .1, busyEdge);
    float soft = max(pixel * .75, .008);
    float road = (1. - smoothstep(-soft, soft, edge)) * mix(clamp(.05 / pixel, 0., .85), clamp(.16 / pixel, 0., 1.), main_);
    vec3 tar = mix(vec3(.66, .62, .55), vec3(.5, .5, .52), main_);
    tar = mix(tar, vec3(.95, .93, .86), main_ * smoothstep(.012, .0, abs(edge + .05) - .002) * (1. - smoothstep(.01, .03, pixel)));
    ground = mix(ground, tar, road * (1. - uMap * .5));
    // At night every spot that is built on has its lamps: one by one from near, and their glow together from far.
    if (uLit > .01) {
      vec3 warm = vec3(0.);
      float size = max(.0085, pixel * .8);
      // Two sowings of them, one turned on the other, so that they do not stand in rows.
      for (int layer = 0; layer < 2; layer++) {
        vec2 turned = layer == 0 ? at * 9. : mat2(.8, .6, -.6, .8) * at * 11. + 3.7;
        vec2 cell = floor(turned);
        float away = length(fract(turned) - .5 - (hash2(cell) - .5) * .86) / (layer == 0 ? 9. : 11.);
        float own = hash(cell + 17.);
        float lamp = step(own, built * .8 - .03) * exp(-away * away / (size * size)) * (.3 + 2.4 * pow(hash(cell + 31.), 3.));
        warm += mix(vec3(1.5, .82, .32), vec3(1.3, 1.16, .92), step(.76, hash(cell + 5.))) * lamp;
      }
      // From far off they run together, brighter where a town is thick and with streets between them still.
      float glow = built * (.1 + .5 * built * built) * (.45 + 1.1 * hash(floor(at * 4.)) * smoothstep(.5, .1, pixel) + .5 * smoothstep(.1, .5, pixel));
      night = mix(warm * 1.7, vec3(1.45, .84, .36) * glow * mix(.85, 3.4, smoothstep(.12, .7, pixel)), smoothstep(.02, .085, pixel));
      night += vec3(1.5, .8, .3) * built * built * .05;
      // Lit roads through the towns, and a thread of light along the motorways.
      night += vec3(1.6, .95, .42) * road * (built * .34 + main_ * .1);
    }
  } else {
    float broad = mix(fbm(at * .33), .47, smoothstep(.5, 2.4, pixel) * .8);
    float clear_ = 1. - smoothstep(.25, 1.1, pixel);
    vec2 slope = clear_ * vec2(fbm(at * 1.7 + vec2(.35, 0.) + 3.) - fine, fbm(at * 1.7 + vec2(0., .35) + 3.) - fine);
    float rough = smoothstep(20., 600., metres) * .8 + .25;
    normal = normalize(normal - vec3(slope.x, 0., slope.y) * 2.2 * rough * (.3 + .7 * exp(-far * .012)));
    ground = imagined(at, metres, normal, broad, fine, grain, pixel);
    ground = mix(ground, vec3(dot(ground, vec3(.33))) * vec3(.62, .68, .72), uForeign * uMap);
  }
  float white = max(uSnow * smoothstep(.35, .6, normal.y + grain * .3), smoothstep(uSnowLine, uSnowLine + 350., metres + (fine - .5) * 500.)) * (1. - water);
  ground = mix(ground, vec3(.9, .94, 1.), white * .92);
  ground *= 1. - uWet * .28;

  ground = mix(ground, vPaint, uPainted * (1. - uForeign));
  float shadow = cloudShadow(at) * (1. - uMap);
  float sun = max(dot(normal, uCastSide), 0.);
  float wrap = max(dot(normal, uCastSide) * .5 + .5, 0.);
  vec3 lit = ground * (uAmbient * (.55 + .45 * normal.y) + uSunColour * (sun * 1.05 + wrap * .12) * (1. - shadow * .72) * (1. - uCover * .72));
  vec3 back = reflect(normalize(way), normal);
  if (water > .01) {
    // Rivers and reservoirs are still, and hold the sky.
    vec2 stir = vec2(noise(at * 9. + uTime * .35), noise(at * 9. - uTime * .3 + 5.)) - .5;
    vec3 calm = normalize(vec3(stir.x * .07, 1., stir.y * .07));
    vec3 mirror = reflect(normalize(way), calm);
    float share = .05 + .95 * pow(1. - max(dot(calm, -normalize(way)), 0.), 4.);
    vec3 surface = mix(vec3(.02, .1, .14) * (uAmbient + uSunColour * .3), air(normalize(vec3(mirror.x, abs(mirror.y) + .02, mirror.z))), share);
    surface += uSunColour * pow(max(dot(calm, normalize(uCastSide - normalize(way))), 0.), 260.) * 1.6 * (1. - uCover * .93);
    lit = mix(lit, surface, water * (1. - uMap));
    ground = mix(ground, vec3(.16, .3, .38), water * uMap * (1. - uPainted));
  }
  // Wet ground takes some of the sky.
  lit += air(normalize(vec3(back.x, abs(back.y), back.z))) * uWet * .16 * pow(1. - max(dot(normal, -normalize(way)), 0.), 3.);
  lit += night * uLit * (1. - white * .4);
  // On the map the relief is modelled softly, whatever the hour, so a colour keeps its meaning.
  vec3 plate = ground * (.5 + .62 * max(dot(normal, normalize(vec3(-.55, .75, -.4))), 0.));
  plate *= 1. - uForeign * .55;
  lit = mix(lit, mix(plate, vec3(.085, .125, .15), uForeign * .85), uMap);
  // Spain is only there to be stood in front of: from high up it sinks into the sea's own dark, away from the frontier.
  lit = mix(lit, lit * .55 + (uZenith * .3 + vec3(.02, .05, .08)) * .3, uForeign * (1. - uRise) * (1. - uMap));
  lit = mix(lit, uZenith * .32 + vec3(.01, .04, .07), uForeign * (1. - uRise) * (1. - uMap) * smoothstep(40., 330., max(at.x - 110., -at.y - 240.)));
  lit = haze(lit, uEye, vAt);

  gl_FragColor = vec4(lit, 1.);
}
`
  .replaceAll("LAND_LEVEL", LAND_LEVEL.toFixed(3))
  .replaceAll("ROAD_IN", ROAD_KM.inside.toFixed(3))
  .replaceAll("ROAD_OUT", ROAD_KM.outside.toFixed(3));

export const SEA_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal;
varying float vCrest;
uniform vec3 uCentre;
uniform float uTime, uWaves;
uniform vec2 uSwell;
/** One trochoidal train of waves: it gathers water into crests. */
void train(vec2 at, vec2 dir, float length_, float height, float t, inout vec3 move, inout vec3 normal) {
  float k = 6.2832 / length_, phase = k * dot(dir, at) - sqrt(.55 * k) * t;
  float s = sin(phase), c = cos(phase);
  move += vec3(-dir.x * height * s * .9, height * c, -dir.y * height * s * .9);
  normal -= vec3(-dir.x * k * height * s, 0., -dir.y * k * height * s);
}
vec2 turn(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
void main() {
  vec3 at = position + vec3(uCentre.x, 0., uCentre.z);
  float away = length(position.xz);
  float calm = exp(-away * .05);
  vec3 move = vec3(0.), normal = vec3(0., 1., 0.);
  float h = uWaves * calm, t = uTime;
  vec2 local = position.xz;
  train(local, uSwell, 7.5, h * .5, t, move, normal);
  train(local, turn(uSwell, .5), 4.1, h * .26, t, move, normal);
  train(local, turn(uSwell, -.8), 2.3, h * .15, t, move, normal);
  train(local, turn(uSwell, 1.2), 1.3, h * .07, t, move, normal);
  at += move;
  vCrest = move.y / max(h, .0001);
  vNormal = normal; vAt = at;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}
`;

export const SEA_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vAt, vNormal;
varying float vCrest;
uniform vec3 uEye;
uniform float uMap, uRain, uWaves;
uniform vec3 uCentre;
${NOISE}${SKY}${HAZE}${LAND_LIGHT}
void main() {
  vec3 way = vAt - uEye;
  float far = length(way);
  vec3 dir = way / far;
  vec2 at = vAt.xz - uCentre.xz;
  float t = uTime;
  // Ripples in two sizes sliding over each other; far away they only spread the light.
  float fade = 1. / (1. + far * .05), close = exp(-far * .12);
  vec2 a = at * .9 + uWind * t * .1, b = at * 5. - uWind.yx * t * .28, c = at * 17. + t * .6;
  float e = .16;
  vec2 bump = vec2(noise(a + vec2(e, 0.)) - noise(a - vec2(e, 0.)), noise(a + vec2(0., e)) - noise(a - vec2(0., e))) * .5;
  bump += vec2(noise(b + vec2(e, 0.)) - noise(b - vec2(e, 0.)), noise(b + vec2(0., e)) - noise(b - vec2(0., e))) * .45 * (.3 + .7 * close);
  bump += vec2(noise(c + vec2(e, 0.)) - noise(c - vec2(e, 0.)), noise(c + vec2(0., e)) - noise(c - vec2(0., e))) * .3 * close;
  float gust = .35 + length(uWind) * .35;
  vec3 normal = normalize(normalize(vNormal) + vec3(bump.x, 0., bump.y) * gust * (.25 + .75 * fade));
  float facing = max(dot(normal, -dir), 0.);
  float mirror = .03 + .97 * pow(1. - facing, 5.);
  vec3 back = reflect(dir, normal);
  back.y = abs(back.y) + .02;
  vec3 sky = air(normalize(back));
  sky = mix(sky, mix(uHorizon, uMiddle, .5) * .8, uCover * .5);
  vec3 body = mix(vec3(.01, .07, .12), vec3(.03, .3, .34), clamp(vCrest * .35 + .25, 0., 1.));
  vec3 colour = body * (uAmbient * .9 + uSunColour * .28 * (1. - uCover * .6));
  // Light through the top of a wave that stands against the sun.
  colour += vec3(.05, .42, .38) * uSunColour * pow(max(dot(dir, uSun), 0.), 3.) * max(vCrest, 0.) * .5 * close * (1. - uCover * .7);
  colour = mix(colour, sky, mirror * .92);
  // The sun's road over the water, and the moon's.
  vec3 half_ = normalize(uCastSide - dir);
  float glint = pow(max(dot(normal, half_), 0.), mix(90., 420., close));
  colour += uSunColour * glint * mix(1.1, 5., close) * (1. - uCover * .93);
  float foam = smoothstep(.55, 1.05, vCrest + (noise(at * 3.1 + uWind * t * .1) - .5) * .9) * smoothstep(.12, .34, uWaves) * smoothstep(.35, .65, noise(at * 13. + t * .4));
  colour = mix(colour, (uAmbient + uSunColour * .5) * .85, foam * .7 * close);
  if (uRain > .02 && close > .02) {
    vec2 cell = floor(at * 7.), in_ = fract(at * 7.) - .5;
    float age = fract(hash(cell) + t * 1.3), ring = length(in_ - (hash2(cell + floor(hash(cell) + t * 1.3)) - .5) * .5);
    colour += (uAmbient * .5) * smoothstep(.05, .0, abs(ring - age * .4)) * (1. - age) * uRain * close;
  }
  colour = haze(colour, uEye, vAt);
  vec3 chart = mix(vec3(.055, .115, .155), vec3(.07, .15, .2), noise(vAt.xz * .02));
  gl_FragColor = vec4(mix(colour, chart, uMap), 1.);
}
`;

/**
 * Clouds are Gaussian splats: thousands of soft ellipsoids, each flattened to the ellipse the camera
 * sees of it, laid one over another from the farthest to the nearest.
 */
export const CLOUD_VERTEX = /* glsl */ `
attribute vec4 aPlace;   // centre, and how much of the sun gets through its cloud to it
attribute vec4 aSpread;  // half-widths, and a seed
attribute vec4 aWithin;  // how much of the sky it sees, how high in its cloud it lies, whether it is smoke (1) or flame (2), and how solid it is
varying vec2 vAt;
varying vec4 vColour;
varying float vSeed, vThin, vFar;
varying vec4 vClip;
varying vec3 vSunward;
varying vec4 vAxes;
uniform vec3 uEye, uFlashAt;
uniform float uRise;
${SKY}
uniform vec3 uCastSide;
uniform float uHaze;
void main() {
  vec4 view = viewMatrix * vec4(aPlace.xyz, 1.);
  float far = -view.z;
  // The ellipsoid's shadow on the screen: its covariance through the camera, as Gaussian splats are drawn.
  mat3 turn = mat3(viewMatrix);
  mat3 spread = mat3(turn[0] * aSpread.x, turn[1] * aSpread.y, turn[2] * aSpread.z);
  vec3 ex = vec3(spread[0].x, spread[1].x, spread[2].x), ey = vec3(spread[0].y, spread[1].y, spread[2].y);
  float a = dot(ex, ex), b = dot(ex, ey), d = dot(ey, ey);
  float middle = (a + d) * .5, reach = sqrt(max((a - d) * (a - d) * .25 + b * b, 0.));
  vec2 long_ = normalize(abs(b) > .0001 ? vec2(b, middle + reach - a) : (a >= d ? vec2(1., 0.) : vec2(0., 1.)));
  vec2 size = sqrt(max(vec2(middle + reach, middle - reach), 0.0001));
  vec2 corner = position.xy * 2.6;
  view.xy += long_ * corner.x * size.x + vec2(-long_.y, long_.x) * corner.y * size.y;
  gl_Position = projectionMatrix * view;
  vClip = gl_Position;
  vAt = corner; vSeed = aSpread.w; vFar = far;
  vSunward = turn * uCastSide; vAxes = vec4(long_, -long_.y, long_.x);

  vec3 dir = normalize(aPlace.xyz - uEye);
  float light = aPlace.w, sky = aWithin.x, soot = min(aWithin.z, 1.), flame = max(aWithin.z - 1., 0.);
  float toward = max(dot(dir, uSun), 0.);
  float silver = pow(toward, 7.) * 1.5 + pow(toward, 48.) * 2.6;
  // The sky lights it from above, and the bright horizon a little from below.
  vec3 under = mix(uHorizon, uMiddle, .22) * mix(.9, .42, uGloom) + uAmbient * .1;
  vec3 colour = under * mix(mix(.62, .5, uGloom), 1.14, sky * .75 + .25 * smoothstep(-.9, .6, aWithin.y));
  colour += uSunColour * light * mix(1.12, .12, smoothstep(.45, 1., uCover));
  colour *= mix(vec3(1.), vec3(.42, .37, .34), soot);
  float bolt = uFlash * exp(-distance(aPlace.xyz, uFlashAt) * .045);
  colour += vec3(.85, .88, 1.15) * bolt * 2.6;
  // The foot of the smoke is lit by the fire itself, most of all by night.
  colour += vec3(1.5, .42, .08) * soot * (1. - smoothstep(-.8, -.4, aWithin.y)) * mix(.25, .5, uNight);
  colour = mix(colour, vec3(3.4, 1.15, .22), flame);
  vThin = silver * light * (1. - smoothstep(.5, 1., uCover)) * (1. - soot);
  float thick = 1. - exp(-pow(far * uHaze * .8, 1.35));
  colour = mix(colour, air(normalize(vec3(dir.x, max(dir.y, .03), dir.z))), thick);
  vColour = vec4(colour, aWithin.w * uRise * smoothstep(2., 11., far) * (1. - thick * .5));
}
`;

export const CLOUD_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vAt;
varying vec4 vColour, vClip;
varying float vSeed, vThin, vFar;
varying vec3 vSunward;
varying vec4 vAxes;
uniform sampler2D uDepth;
uniform float uCover;
uniform vec2 uPlanes;
uniform vec3 uSunColour;
uniform float uTime;
${NOISE}
void main() {
  float r = dot(vAt, vAt);
  if (r > 6.7) discard;
  // Torn at the edges, more the farther from the middle: what keeps a pile of soft balls from looking like one.
  float torn = noise(vAt * 1.6 + vSeed * 91. + uTime * .025) * .65 + noise(vAt * 4.2 + vSeed * 37. - uTime * .04) * .35;
  float alpha = smoothstep(.06, .62, exp(-r * .55) * (.45 + torn * 1.05)) * vColour.a;
  float depth = texture2D(uDepth, vClip.xy / vClip.w * .5 + .5).x;
  float behind = uPlanes.x * uPlanes.y / (uPlanes.y - depth * (uPlanes.y - uPlanes.x));
  alpha *= clamp((behind - vFar) * .25 + .5, 0., 1.);
  if (alpha < .003) discard;
  // Each splat is lit as a puff with a round side to the sun: that is what makes a cloud billow.
  vec2 face = (vAxes.xy * vAt.x + vAxes.zw * vAt.y) * .5 + (torn - .5) * .9;
  float lit = dot(normalize(vec3(face, .8)), vSunward);
  float relief = mix(.24, .1, smoothstep(.5, 1., uCover));
  vec3 colour = vColour.rgb * (1. + relief * lit - relief * .35) + uSunColour * vThin * (1. - alpha) * .55;
  gl_FragColor = vec4(colour * alpha, alpha);
}
`;

/** The woods: each splat a crown, or a clump of them, stood where the map of the land's cover has a wood, or on the islands where the ground is drawn as one. */
export const WOOD_VERTEX = /* glsl */ `
attribute vec4 aTree; // where it stands, and a number of its own, negative where no map says there is a wood
varying vec2 vAt;
varying vec3 vLight, vShade, vBody, vFoot, vAir;
varying float vSeed, vThick;
uniform float uMap, uRise, uDry, uWet, uSnow, uSnowLine;
uniform vec3 uEye;
${NOISE}${SKY}${HAZE}${LAND_LIGHT}${PHOTOGRAPH}
void main() {
  vec2 at = aTree.xz;
  float own = abs(aTree.w);
  bool mapped = aTree.w > 0.;
  float broad = fbm(at * .33), fine = fbm(at * 1.7 + 3.);
  float metres = aTree.y / ${TALLER.toFixed(1)} * 1000.;
  float wooded = mapped ? 1. : smoothstep(.45, .56, fine * .6 + broad * .45) * (1. - smoothstep(900., 1300., metres)) * smoothstep(6., 30., metres);
  float far = distance(aTree.xyz, uEye);
  // Far off a crown is thinner than a pixel, and the photograph has the wood already.
  float size = mix(.055, .125, fract(own * 7.31)) * step(own * .98 + .01, wooded) * uRise * (1. - uMap) * (1. - smoothstep(38., 62., far + own * 14.));
  vec3 centre = aTree.xyz + vec3(0., size * .55, 0.);
  vec4 view = viewMatrix * vec4(centre, 1.);
  // Pines stand taller than they are wide, cork oaks the other way round.
  float moist = clamp(.52 - at.y * .0026 - at.x * .0018 + (broad - .5) * .7, 0., 1.);
  float tall = mix(.8, 1.35, moist * fract(own * 3.7));
  view.xy += position.xy * size * vec2(1.1, tall);
  gl_Position = size < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
  vAt = position.xy; vSeed = own;
  vShade = mat3(viewMatrix) * uCastSide;
  vec3 body = mix(vec3(.29, .35, .17), vec3(.14, .28, .14), moist) * (.8 + .6 * fract(own * 13.7));
  // On the mainland each takes the colour the wood has in the photograph.
  if (mapped) body = mix(body * .8, min(textureLod(uWhole, spotOf(at, uWholeAt), 0.).rgb, vec3(.2, .27, .17)) * (1. + .6 * fract(own * 13.7)), .65);
  body = mix(body, vec3(.86, .9, .97), max(uSnow * .75, smoothstep(uSnowLine, uSnowLine + 350., metres) * .7));
  float open = (1. - cloudShadow(at) * .72) * (1. - uCover * .72);
  vBody = body * (1. - uWet * .25);
  vLight = uSunColour * open;
  vFoot = uAmbient;
  // Black through the haze gives what the air adds; white gives what it lets by.
  vAir = haze(vec3(0.), uEye, centre);
  vThick = haze(vec3(1.), uEye, centre).g - vAir.g;
}
`;

export const WOOD_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vAt;
varying vec3 vLight, vShade, vBody, vFoot, vAir;
varying float vSeed, vThick;
${NOISE}
void main() {
  float ragged = noise(vAt * 2.6 + vSeed * 83.) * .6 + noise(vAt * 6. + vSeed * 51.) * .4;
  float r = dot(vAt, vAt);
  // The splat's own fall-off, cut where it thins: with an edge, crowns hide one another without being put in order.
  if (exp(-r * 1.5) * (.55 + ragged * .9) < .34) discard;
  vec3 side = normalize(vec3(vAt + (ragged - .5) * .9, sqrt(max(1. - r, .05))));
  float sun = max(dot(side, vShade) * .75 + .25, 0.);
  vec3 colour = vBody * (vFoot * (.45 + .5 * smoothstep(-.9, .8, vAt.y)) + vLight * sun * 1.15) * (.72 + ragged * .5);
  gl_FragColor = vec4(colour * vThick + vAir, 1.);
}
`;

/** Houses: a box under a pitched roof, or under a flat one in the middle of a city, many times larger than life so that they can be seen. */
export const HOUSE_VERTEX = /* glsl */ `
attribute vec3 aFace;  // which way the side faces
attribute vec4 aHouse; // where it stands, and a number of its own
attribute float aDense; // how much of what is round it is built on
varying vec3 vColour;
varying vec3 vAir;
varying float vThick;
varying vec2 vWall;
varying float vWindow, vOwn;
uniform float uRise, uMap, uWet, uSnow, uSnowLine;
uniform vec3 uEye;
${NOISE}${SKY}${HAZE}${LAND_LIGHT}
void main() {
  float own = aHouse.w, far = distance(aHouse.xyz, uEye);
  float city = step(.93, aDense) * step(.4, fract(own * 17.3));
  float shown = uRise * (1. - uMap) * (1. - smoothstep(26., 44., far + own * 9.));
  vec3 size = mix(vec3(.034, .03, .026) * (.8 + .6 * fract(own * 7.7)), vec3(.045, .06 + .09 * fract(own * 5.1), .04), city) * shown;
  vec3 at = position;
  // The ridge comes down to the eaves where the roof is flat.
  at.y = mix(at.y, min(at.y, 1.), city);
  at *= size;
  float turn = own * 6.2832, c = cos(turn), s = sin(turn);
  mat2 round = mat2(c, s, -s, c);
  at.xz = round * at.xz;
  vec3 face = normalize(mix(aFace, vec3(0., 1., 0.), city * step(.2, aFace.y)));
  face.xz = round * face.xz;
  vec3 stand = aHouse.xyz + at;
  gl_Position = shown < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(stand, 1.);
  bool roof = aFace.y > .2;
  vec3 wall = mix(vec3(.93, .9, .84), mix(vec3(.9, .78, .58), vec3(.86, .66, .56), fract(own * 41.)), step(.72, fract(own * 23.)));
  vec3 tiles = mix(vec3(.72, .36, .22), vec3(.58, .29, .19), fract(own * 31.));
  vec3 body = roof ? mix(tiles, vec3(.62, .6, .58), city) : wall;
  float metres = aHouse.y / ${TALLER.toFixed(1)} * 1000.;
  if (roof) body = mix(body, vec3(.92, .95, 1.), max(uSnow, smoothstep(uSnowLine, uSnowLine + 350., metres)) * .9);
  body *= 1. - uWet * .2;
  float open = (1. - cloudShadow(aHouse.xz) * .72) * (1. - uCover * .72);
  vColour = body * (uAmbient * (.6 + .4 * face.y) + uSunColour * open * (max(dot(face, uCastSide), 0.) * 1.05 + .1)) * (roof ? 1. : .75 + .25 * position.y);
  vWall = roof ? vec2(-1.) : vec2(abs(aFace.x) > .5 ? position.z : position.x, position.y);
  vWindow = roof ? 0. : 1.; vOwn = own;
  vAir = haze(vec3(0.), uEye, stand);
  vThick = haze(vec3(1.), uEye, stand).g - vAir.g;
}
`;
export const HOUSE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColour, vAir;
varying float vThick, vWindow, vOwn;
varying vec2 vWall;
uniform float uLit;
void main() {
  vec3 colour = vColour;
  // Two windows to a wall, and a light on in some.
  vec2 pane = abs(fract(vec2(vWall.x + 1., vWall.y * 1.4)) - vec2(.5, .55));
  float glass = vWindow * (1. - step(.2, pane.x)) * (1. - step(.24, pane.y));
  colour = mix(colour, colour * .35, glass);
  colour += glass * uLit * step(.4, fract(vOwn * 57. + floor(vWall.x + 1.) * .37)) * vec3(1.9, 1.15, .5);
  colour += vWindow * uLit * vec3(.32, .19, .08);
  gl_FragColor = vec4(colour * vThick + vAir, 1.);
}
`;

export const POINT_VERTEX = /* glsl */ `
attribute vec4 aLight; // colour, and size
varying vec3 vColour;
uniform float uPixels, uLit, uTime;
uniform vec3 uEye;
void main() {
  vec4 view = viewMatrix * vec4(position, 1.);
  float far = -view.z;
  gl_Position = projectionMatrix * view;
  float size = aLight.w * uPixels / max(far, 1.);
  gl_PointSize = clamp(size, 1.4, 26.);
  float shiver = .82 + .18 * sin(uTime * 3. + position.x * 91. + position.z * 47.);
  vColour = aLight.rgb * uLit * shiver * min(1., size / 1.4) * exp(-far * .006);
}
`;
export const POINT_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColour;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vColour * (exp(-r * r * 5.) + .15 * max(1. - r, 0.)), 1.);
}
`;

/** Cars on the busiest roads at night, each running along its own stretch: white lights one way and red the other. */
export const CAR_VERTEX = /* glsl */ `
attribute vec3 aFrom, aTo;
attribute vec2 aCar; // where along it starts, and how fast it goes; backwards it shows its other lights
varying vec3 vColour;
uniform float uPixels, uLit, uTime;
uniform vec3 uEye;
void main() {
  float along = fract(aCar.x + uTime * aCar.y);
  vec3 at = mix(aFrom, aTo, along) + vec3(0., .02, 0.);
  // Each way keeps to its own side.
  vec2 way = normalize(aTo.xz - aFrom.xz) * sign(aCar.y);
  at.xz += vec2(-way.y, way.x) * .022;
  vec4 view = viewMatrix * vec4(at, 1.);
  float far = max(-view.z, 1.), size = .05 * uPixels / far;
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(size, 1.6, 9.);
  // A car coming towards the eye shows white, and one going away red.
  float coming = dot(way, normalize(uEye.xz - at.xz));
  vColour = mix(vec3(1.7, .16, .08), vec3(1.8, 1.65, 1.35), smoothstep(-.25, .25, coming)) * uLit * min(1., size / 1.2) * (1. - smoothstep(40., 60., far));
}
`;

/** Rain and snow: short streaks in a box that goes wherever the eye goes. */
export const FALL_VERTEX = /* glsl */ `
attribute vec4 aDrop;
varying float vFade;
varying vec2 vAt;
uniform vec3 uEye;
uniform float uTime, uRain, uSnowing;
uniform vec2 uWind;
void main() {
  bool snow = uSnowing > uRain;
  vec3 box = snow ? vec3(9., 7., 9.) : vec3(15., 11., 15.);
  float speed = snow ? .75 + aDrop.w * .5 : 15. + aDrop.w * 6.;
  vec3 lean = vec3(uWind.x, 0., uWind.y) * (snow ? .5 : 2.4);
  vec3 at = aDrop.xyz * box + (vec3(0., -speed, 0.) + lean) * uTime;
  if (snow) at.xz += vec2(sin(uTime * 1.3 + aDrop.w * 50.), cos(uTime * 1.1 + aDrop.w * 70.)) * .22;
  at = mod(at - uEye, box) - box * .5;
  vec3 view = (mat3(viewMatrix) * at);
  vec3 along = mat3(viewMatrix) * normalize(vec3(0., -speed, 0.) + lean);
  vec2 way = normalize(along.xy + .0001);
  float wide = snow ? .022 + aDrop.w * .02 : .0055, tall = snow ? wide : .33;
  view.xy += vec2(-way.y, way.x) * position.x * wide + way * position.y * tall;
  gl_Position = projectionMatrix * vec4(view, 1.);
  vAt = position.xy;
  vFade = smoothstep(.4, 1.6, -view.z) * smoothstep(6.5, 3., -view.z) * step(aDrop.w * 1.02, max(uRain, uSnowing) * 1.1);
}
`;
export const FALL_FRAGMENT = /* glsl */ `
precision highp float;
varying float vFade;
varying vec2 vAt;
uniform vec3 uAmbient;
uniform float uRain, uSnowing, uFlash;
void main() {
  bool snow = uSnowing > uRain;
  float shape = snow ? smoothstep(1., .1, length(vAt)) : (1. - abs(vAt.x)) * smoothstep(1., .3, abs(vAt.y));
  float alpha = shape * vFade * (snow ? .85 : .3 + uFlash * .5);
  gl_FragColor = vec4((uAmbient * (snow ? 1.15 : .9) + .12 + uFlash) * alpha, alpha);
}
`;

export const BOLT_VERTEX = /* glsl */ `
attribute float aPower;
varying float vPower;
void main() { vPower = aPower; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;
export const BOLT_FRAGMENT = /* glsl */ `
precision highp float;
varying float vPower;
uniform float uBolt;
void main() { gl_FragColor = vec4(vec3(3.2, 3.3, 4.4) * uBolt * vPower, uBolt * vPower); }
`;

/** Lays the cloud over the opaque world, and fine rain over both, at full size: what the glass then looks through. */
export const JOIN_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uWorld, uClouds, uNear;
void main() {
  vec3 colour = texture2D(uWorld, vUv).rgb;
  vec4 back = texture2D(uClouds, vUv), front = texture2D(uNear, vUv);
  colour = colour * (1. - back.a) + back.rgb;
  colour = colour * (1. - front.a) + front.rgb;
  gl_FragColor = vec4(min(colour, 24.), 1.);
}
`;

/** Drops on the glass, drawn as soft mounds that run together where they touch. */
export const DROP_VERTEX = /* glsl */ `
attribute vec4 aDrop; // place, radius, stretch
varying vec2 vAt;
varying float vStretch, vTurn;
uniform vec2 uGlass;
void main() {
  vAt = position.xy; vStretch = aDrop.w; vTurn = aDrop.x * 1.7;
  vec2 size = vec2(1., 1. + aDrop.w) * aDrop.z * 1.7;
  vec2 at = (aDrop.xy + position.xy * size + vec2(0., aDrop.w * aDrop.z * .8)) / uGlass;
  gl_Position = vec4(at * 2. - 1., 0., 1.);
}
`;
export const DROP_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vAt;
varying float vStretch, vTurn;
void main() {
  vec2 at = vAt;
  // A running drop is a head with a tail, and one at rest is never quite round.
  at.x *= 1. + max(at.y, 0.) * vStretch * .9;
  at *= 1. + .13 * sin(atan(at.y, at.x) * 2. + vTurn) + .07 * sin(atan(at.y, at.x) * 3. + vTurn * 2.3);
  float r = dot(at, at);
  if (r > 1.) discard;
  gl_FragColor = vec4((1. - r) * (1. - r), 0., 0., 1.);
}
`;

/** Breath and fine droplets on the glass: they gather by themselves, and drops and fingers wipe them off. */
export const MIST_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec2 uGather; // what it tends to, and how fast
void main() { gl_FragColor = vec4(uGather.x, 0., 0., uGather.y); }
`;
export const WIPE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vAt;
varying float vStretch;
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.) discard;
  gl_FragColor = vec4(0., 0., 0., smoothstep(1., .35, r));
}
`;

/** The pane between the reader and the world. */
export const GLASS_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene, uDrops, uMist;
uniform vec2 uGlass, uSunAt;
uniform float uTime, uGlare, uRain, uFrost, uHeat, uFlash, uGrain;
uniform vec3 uSunColour, uAmbient;
${NOISE}
vec3 seen(vec2 at, float blur) { return textureLod(uScene, clamp(at, .002, .998), blur).rgb; }
/** Round the corners off a small mip level: four looks, a texel apart. */
vec3 soft(vec2 at, float blur) {
  vec2 texel = exp2(blur) * .5 / vec2(textureSize(uScene, 0));
  return (seen(at + texel * vec2(1., .4), blur) + seen(at + texel * vec2(-.4, 1.), blur) + seen(at + texel * vec2(-1., -.4), blur) + seen(at + texel * vec2(.4, -1.), blur)) * .25;
}
/** Fine droplets that never run: one to a cell, gone where the glass was wiped. */
vec3 beads(vec2 at, float size, float amount) {
  vec2 cell = floor(at / size), in_ = fract(at / size) - .5;
  vec2 rnd = hash2(cell + size);
  float r = (.1 + .28 * rnd.x * rnd.x) * smoothstep(1. - amount, 1.2 - amount, hash(cell * 1.3 + size) + .1);
  vec2 off = in_ - (rnd - .5) * .5;
  float d = length(off * vec2(1.1, .92 + rnd.y * .15));
  float mask = r < .02 ? 0. : 1. - smoothstep(r * .7, r, d);
  return vec3(off / max(r, .02) * mask, mask);
}
float mound(vec2 at) { return texture2D(uDrops, at).r; }
void main() {
  vec2 px = vUv * uGlass;
  vec2 texel = 1.5 / vec2(textureSize(uDrops, 0));
  float shorter = min(uGlass.x, uGlass.y);

  float h = mound(vUv);
  vec2 lean = vec2(mound(vUv + vec2(texel.x, 0.)) - mound(vUv - vec2(texel.x, 0.)), mound(vUv + vec2(0., texel.y)) - mound(vUv - vec2(0., texel.y)));
  float drop = smoothstep(.2, .3, h);
  float mist = texture2D(uMist, vUv).r;

  vec2 bend = vec2(0.);
  float bead = 0.;
  if (mist > .01) {
    vec3 one = beads(px, 13., mist * .8), two = beads(px + 71., 6.5, mist);
    bead = max(one.z, two.z) * (1. - drop);
    bend = (one.z > two.z ? one.xy : two.xy) * bead;
  }

  // Frost grows in from the edges, along needles.
  float rim = min(min(vUv.x, 1. - vUv.x) * uGlass.x, min(vUv.y, 1. - vUv.y) * uGlass.y) / shorter;
  float frost = 0.; vec2 needle = vec2(0.);
  if (uFrost > .01) {
    vec2 f = px / shorter * 9.;
    float leaf = abs(fbm(f + fbm(f * 1.7) * 1.6) - .5) * 2.;
    float vein = abs(fbm(f * 2.6 + leaf * 2.) - .5) * 2.;
    frost = smoothstep(.0, .5, uFrost * .34 - rim * 1.25 + (1. - leaf) * .22 * uFrost) ;
    frost *= .45 + .55 * (1. - smoothstep(.0, .5, vein));
    needle = (vec2(vein, leaf) - .4) * .05 * frost;
  }

  vec2 at = vUv;
  if (uHeat > .01) at += vec2(noise(vec2(px.x * .02, px.y * .035 - uTime * 2.2)) - .5, noise(vec2(px.x * .03 + 9., px.y * .03 - uTime * 1.8)) - .5) * .006 * uHeat * smoothstep(.62, .2, vUv.y);

  float blur = mist * 2.1 * (1. - bead) + frost * 4.;
  vec3 colour = blur > .3 ? soft(at + needle, blur) : seen(at + needle, blur);
  // A bead or a drop is a lens: it holds the whole view, small and upside down.
  float lens = max(drop, bead);
  if (lens > .01) {
    vec2 n = drop > .01 ? lean * 1.5 : -bend * .55;
    vec2 through = vUv + n * vec2(.3, .3 * uGlass.x / uGlass.y) * (drop > .01 ? 1.3 : .7);
    vec3 inside = seen(through, 1.) * 1.12 + uAmbient * .05;
    vec2 normal = drop > .01 ? -lean * 2.6 : bend;
    float steep = clamp(length(normal), 0., 1.);
    inside *= 1. - steep * steep * steep * .42;
    inside += (uAmbient * .35 + uSunColour * .5 + uFlash) * pow(max(dot(normalize(vec3(normal, .75)), normalize(vec3(-.42, .72, .62))), 0.), 26.) * .9;
    inside += uAmbient * .1 * smoothstep(.35, 1., steep) * smoothstep(.2, -.8, normal.y);
    colour = mix(colour, inside, lens * (drop > .01 ? 1. : .85));
  }
  // A little daylight caught in the breath and the ice.
  colour = mix(colour, colour * .82 + uAmbient * .2, mist * .5 * (1. - lens));
  colour = mix(colour, uAmbient * .55 + colour * .5 + vec3(.05, .07, .1), frost * .6);

  // What is brighter than the screen spills over it.
  vec3 spill = max(soft(at, 3.) - .92, 0.) * .3 + max(soft(at, 4.6) - .85, 0.) * .42 + max(soft(at, 6.) - .75, 0.) * .5;
  colour += spill;

  if (uGlare > .003) {
    // How much of the sun gets to the lens is read off the picture itself: cloud and hills in the way count by being there.
    vec2 inside = clamp(uSunAt, .01, .99);
    float beam = uGlare * smoothstep(.45, 2.4, dot(seen(inside, 3.5), vec3(.4)));
    beam = max(beam, uGlare * .28 * step(.001, distance(inside, uSunAt)));
    vec2 way = (vUv - uSunAt) * uGlass / shorter;
    float d = length(way), angle = atan(way.y, way.x);
    float rays = .5 + .5 * noise(vec2(angle * 5.5, uTime * .05)) * noise(vec2(angle * 17. + 3., uTime * .08)) * 2.;
    vec3 veil = uSunColour * (exp(-d * 3.2) * .36 * rays + exp(-d * 1.1) * .085);
    veil += uSunColour * vec3(1., .82, .62) * exp(-abs(way.y) * 34.) * exp(-abs(way.x) * 1.6) * .42;
    // Its ghosts, on the line through the middle of the glass.
    vec2 line = (vec2(.5) - uSunAt);
    for (int i = 0; i < 5; i++) {
      float k = float(i), along = .55 + k * .36, size = .035 + .06 * hash(vec2(k, 3.));
      float g = length((vUv - uSunAt - line * along) * uGlass / shorter);
      vec3 tint = .5 + .5 * cos(vec3(0., 2.1, 4.2) + k * 1.7);
      veil += tint * uSunColour * (smoothstep(size, size * .86, g) * .05 + smoothstep(size * .12, .0, abs(g - size)) * .06);
    }
    // Nobody's phone is clean.
    float smear = fbm(px / shorter * vec2(3., 11.) + 5.) * fbm(px / shorter * 21.);
    veil += uSunColour * smoothstep(.2, .55, smear) * exp(-d * 1.5) * .3;
    colour += veil * beam;
  }

  colour += vec3(.6, .66, .9) * uFlash * .12;
  // Shoulder: what is past white goes to white softly, keeping its hue a while.
  colour = mix(colour, 1. - exp(-(colour - .72) * 1.9) * .28 + vec3(0.), step(.72, colour));
  vec2 off = vUv - .5;
  colour *= 1. - dot(off, off) * .42;
  colour += (hash(px + fract(uTime) * 61.) - .5) * uGrain;
  gl_FragColor = vec4(colour, 1.);
}
`;

/** The map's lines: borders, shores and rivers. */
export const LINE_VERTEX = /* glsl */ `
varying vec3 vAt;
void main() { vec4 at = modelMatrix * vec4(position, 1.); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }
`;
export const LINE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vAt;
uniform vec4 uInk;
uniform float uMap;
void main() { gl_FragColor = vec4(uInk.rgb, uInk.a * uMap); }
`;
