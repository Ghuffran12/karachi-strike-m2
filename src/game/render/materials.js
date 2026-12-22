// Procedural world materials. No image files: every surface is a world-space shader pattern (brick, windows, asphalt,
// paving, corrugated metal ...) layered on MeshStandardMaterial, so geometry of any size is textured consistently.
import * as THREE from 'three'

export const SHARED = { uNight: { value: 1 }, uTime: { value: 0 }, uBlackout: { value: 0 } }

// key: [baseColor, pattern, roughness, metalness, emissive?]
export const MATS = {
  concrete: [0x8d8b85, 0, 0.95, 0], plaster: [0xb7ab95, 7, 0.95, 0], brick: [0x8b5b49, 1, 0.9, 0], asphalt: [0x303236, 3, 0.92, 0],
  paving: [0x8c887f, 4, 0.9, 0], roof: [0x6a655e, 0, 0.95, 0], facade: [0x9b978d, 2, 0.9, 0], glass: [0x587a8c, 8, 0.12, 0.3],
  wood: [0x7a5a3a, 6, 0.85, 0], metal: [0x6a6e74, 0, 0.45, 0.65], car: [0xffffff, 8, 0.3, 0.55], truckart: [0xffffff, 12, 0.5, 0.3],
  container: [0xffffff, 5, 0.6, 0.4], rickshaw: [0x3a7a3a, 5, 0.6, 0.2], bike: [0x222222, 0, 0.5, 0.5], barrel: [0x3a5a8a, 5, 0.55, 0.5],
  shutter: [0x7a7c80, 5, 0.6, 0.5], fence: [0x5a5e62, 10, 0.7, 0.4], barrier: [0x9a9890, 11, 0.9, 0], rubber: [0x141414, 0, 0.9, 0],
  canvas: [0xc0392b, 12, 0.95, 0], paint: [0xe8d44a, 0, 0.8, 0], foliage: [0x35582f, 9, 0.95, 0], lampglow: [0xffd9a0, 0, 0.4, 0, 0xffc977],
  ground: [0x4a4636, 0, 1, 0], dirt: [0x6a5a42, 13, 1, 0], grass: [0x3c5a30, 9, 1, 0], sand: [0xb59a6a, 13, 1, 0], floor: [0x8a8478, 4, 0.8, 0],
  tiles: [0xc9c3b4, 4, 0.5, 0], carpet: [0x5a4a4a, 0, 1, 0], wall_dark: [0x3a3c40, 0, 0.9, 0], gate: [0x5a5e66, 5, 0.5, 0.6],
  hazard: [0xd9a82e, 11, 0.7, 0.2], sign: [0x3a7a4a, 0, 0.6, 0], marble: [0xd8d2c4, 4, 0.3, 0.1], stone: [0xb09a74, 4, 0.95, 0],
}

const VERT_HEAD = 'varying vec3 vWP; varying vec3 vWN;'
const VERT_BODY = `
vec4 wp4 = vec4(transformed, 1.0);
vec3 wn0 = objectNormal;
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; wn0 = mat3(instanceMatrix) * wn0;
#endif
vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn0);`

const FRAG_HEAD = `
varying vec3 vWP; varying vec3 vWN; uniform float uNight; uniform float uTime; uniform float uBlackout;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p)*0.5 + vn(p*2.1)*0.25 + vn(p*4.3)*0.125; }`

const FRAG_PAT = `
vec3 emis = vec3(0.0);
vec3 an = abs(normalize(vWN));
vec2 uv = an.y > 0.6 ? vWP.xz : (an.x > an.z ? vec2(vWP.z, vWP.y) : vec2(vWP.x, vWP.y));
float m = 1.0; float g = fbm(uv * 3.0);
#if PAT == 0
  m = 0.82 + 0.3 * g;
#elif PAT == 1
  vec2 b = uv / vec2(0.55, 0.18); float row = floor(b.y); b.x += mod(row, 2.0) * 0.5; vec2 f = fract(b);
  float mort = max(step(f.x, 0.05), step(f.y, 0.1)); float id = h21(floor(b));
  m = mix(0.7 + 0.45 * id, 0.5, mort) * (0.9 + 0.2 * g);
#elif PAT == 2
  float fh = 3.2; float fy = fract(uv.y / fh); float fx = fract(uv.x / 3.1);
  vec2 cell = vec2(floor(uv.x / 3.1), floor(uv.y / fh));
  float win = step(0.18, fx) * step(fx, 0.82) * step(0.3, fy) * step(fy, 0.84) * step(an.y, 0.5);
  float lit = step(0.66, h21(cell + 7.0)) * step(0.5, uNight) * (1.0 - uBlackout);
  float flick = 0.85 + 0.15 * sin(uTime * 3.0 + h21(cell) * 40.0);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.3 * g), vec3(0.05, 0.08, 0.11) + 0.08 * h21(cell), win);
  emis += win * lit * vec3(1.0, 0.78, 0.45) * (0.5 + 0.5 * h21(cell + 3.0)) * flick;
  float band = step(fy, 0.07) * (1.0 - win); diffuseColor.rgb *= 1.0 - 0.25 * band;
#elif PAT == 3
  m = 0.78 + 0.35 * fbm(uv * 1.5) + 0.14 * h21(floor(uv * 16.0));
#elif PAT == 4
  vec2 b = uv / 0.6; vec2 f = fract(b); float l = max(step(f.x, 0.04), step(f.y, 0.04)); m = mix(0.85 + 0.25 * h21(floor(b)), 0.55, l);
#elif PAT == 5
  m = 0.78 + 0.25 * sin((an.x > an.z ? vWP.z : vWP.x) * 18.0) + 0.1 * g;
#elif PAT == 6
  float pl = floor((an.y > 0.6 ? vWP.x : vWP.y) * 5.0); m = 0.75 + 0.35 * h21(vec2(pl, 3.0)) + 0.1 * g;
#elif PAT == 7
  m = 0.85 + 0.25 * fbm(uv * 1.2) - 0.18 * smoothstep(0.5, 1.0, fbm(vec2(uv.x * 0.7, uv.y * 0.15)));
#elif PAT == 8
  m = 0.8 + 0.4 * fbm(uv * 0.8);
#elif PAT == 9
  m = 0.65 + 0.6 * fbm(vWP.xz * 2.0 + vWP.y * 1.3);
#elif PAT == 10
  vec2 f = fract(uv * 3.0); m = 0.5 + 0.55 * step(0.12, min(abs(f.x - 0.5), abs(f.y - 0.5)) * 4.0);
#elif PAT == 11
  m = 0.8 + 0.3 * g; float bandz = step(0.5, fract((vWP.x + vWP.z) * 0.7)) * step(0.3, vWP.y) * step(vWP.y, 0.75);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.12, 0.1), bandz * 0.85);
#elif PAT == 12
  m = 0.85 + 0.25 * step(0.5, fract(uv.x * 1.6)) * 0.6 + 0.1 * g;
#elif PAT == 13
  m = 0.75 + 0.45 * fbm(uv * 0.9) + 0.1 * h21(floor(uv * 20.0));
#endif
diffuseColor.rgb *= m;`

const cache = new Map()

export function getMat(key) {
  let m = cache.get(key)
  if (m) return m
  const d = MATS[key] || MATS.concrete
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: d[2], metalness: d[3], emissive: d[4] ? d[4] : 0x000000, emissiveIntensity: d[4] ? 3.2 : 0 })
  const pat = d[1]
  m.defines = { PAT: pat }
  m.customProgramCacheKey = () => 'ks' + pat
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = SHARED.uNight; sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uBlackout = SHARED.uBlackout
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_PAT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += emis;')
  }
  cache.set(key, m)
  return m
}

export const baseColor = (key) => (MATS[key] || MATS.concrete)[0]

/** Plain lit material for characters/props (vertex-coloured instances). */
export function plainMat(opts = {}) {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05, ...opts })
}

export function disposeMaterials() { for (const m of cache.values()) m.dispose(); cache.clear() }
