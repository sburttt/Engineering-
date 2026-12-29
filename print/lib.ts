/**
 * Shared solid-modelling helpers for the 3D-print builds. Units: millimetres.
 * Print frame: +X forward (nose), +Y port (left wing), +Z up.
 */
import Module, { type CrossSection, type Manifold } from 'manifold-3d';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const wasm = await Module();
wasm.setup();
export const { Manifold: M, CrossSection: CS, Mesh } = wasm;
export type Solid = Manifold;
export type V2 = [number, number];
export type V3 = [number, number, number];

export const union = (s: Solid[]) => M.union(s);
export const hull = (pts: V3[]) => M.hull(pts);
export const mirrorY = (s: Solid) => s.mirror([0, 1, 0]);
/** A solid plus its mirror image across the centreline. */
export const both = (s: Solid) => union([s, mirrorY(s)]);

/** Closed solid between an upper and a lower grid that share the same plan positions. */
export function gridSolid(nu: number, nv: number, top: (i: number, j: number) => V3, bot: (i: number, j: number) => V3): Solid {
  const W = nv + 1;
  const N = (nu + 1) * W;
  const pos = new Float32Array(N * 6);
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      pos.set(top(i, j), (i * W + j) * 3);
      pos.set(bot(i, j), (N + i * W + j) * 3);
    }
  const t: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => t.push(a, b, c, a, c, d);
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * W + j;
      quad(a, a + W, a + W + 1, a + 1);
      quad(N + a, N + a + 1, N + a + W + 1, N + a + W);
    }
  for (let i = 0; i < nu; i++) {
    const a = i * W;
    quad(a, N + a, N + a + W, a + W);
    const b = a + nv;
    quad(b, b + W, N + b + W, N + b);
  }
  for (let j = 0; j < nv; j++) {
    quad(j, j + 1, N + j + 1, N + j);
    const b = nu * W + j;
    quad(b, N + b, N + b + 1, b + 1);
  }
  const build = (tri: number[]) => new M(new Mesh({ numProp: 3, vertProperties: pos, triVerts: new Uint32Array(tri) }));
  const s = build(t);
  if (s.volume() > 0) return s;
  const f: number[] = [];
  for (let i = 0; i < t.length; i += 3) f.push(t[i], t[i + 2], t[i + 1]);
  return build(f);
}

/** Plan-view stroke of constant width along polylines. */
export function stroke(lines: V2[][], width: number): CrossSection {
  const parts: CrossSection[] = [];
  const r = width / 2;
  const dot = CS.circle(r, 10);
  for (const l of lines)
    for (let i = 0; i < l.length - 1; i++) {
      const [a, b] = [l[i], l[i + 1]];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
      parts.push(CS.hull([dot.translate(a), dot.translate(b)]));
    }
  return CS.union(parts);
}

export const prism = (cs: CrossSection, z0: number, z1: number) => cs.extrude(z1 - z0).translate([0, 0, z0]);
export const poly = (pts: V2[]) => new CS([pts], 'NonZero');

/** Loft through convex sections by joining the hull of each neighbouring pair. */
export function loft(sections: V3[][]): Solid {
  const out: Solid[] = [];
  for (let i = 0; i < sections.length - 1; i++) out.push(hull([...sections[i], ...sections[i + 1]]));
  return union(out);
}

/* ---- stencil lettering: strokes on a 4 × 6 cell ---- */
const G: Record<string, V2[][]> = {
  A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 2.4], [4, 2.4]]],
  C: [[[4, 6], [1, 6], [0, 5], [0, 1], [1, 0], [4, 0]]],
  D: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 6], [1, 6], [0, 5], [0, 1], [1, 0], [4, 0], [4, 3], [2.2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[0, 0], [0, 6]]],
  J: [[[4, 6], [4, 1], [3, 0], [1, 0], [0, 1]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [[[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]]],
  P: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.8], [3, 2.8], [0, 2.8]]],
  R: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.8], [3, 2.8], [0, 2.8]], [[2.2, 2.8], [4, 0]]],
  S: [[[4, 6], [1, 6], [0, 5], [0, 4], [1, 3], [3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  '7': [[[0, 6], [4, 6], [1.4, 0]]],
  '-': [[[0.6, 3], [3.4, 3]]],
};
/** Lettering of height h, centred on the origin, reading along +X with +Y up the letter. */
export function lettering(text: string, h: number, weight: number, track = 2): CrossSection {
  const k = h / 6;
  const lines: V2[][] = [];
  let x = 0;
  for (const c of text) {
    if (c === ' ') {
      x += 3.4;
      continue;
    }
    const g = G[c];
    if (!g) throw new Error(`no glyph for ${c}`);
    for (const l of g) lines.push(l.map(([a, b]) => [(a + x) * k, b * k] as V2));
    x += (c === 'I' ? 0 : 4) + track;
  }
  return stroke(lines, weight).translate([-((x - track) * k) / 2, -h / 2]);
}

/* ---- output ---- */
export function writeStl(path: string, s: Solid) {
  mkdirSync(dirname(path), { recursive: true });
  const m = s.getMesh();
  const nT = m.triVerts.length / 3;
  const buf = Buffer.alloc(84 + nT * 50);
  buf.write('mm, +X nose, +Z up', 0);
  buf.writeUInt32LE(nT, 80);
  const P = m.vertProperties;
  const S = m.numProp;
  let o = 84;
  for (let i = 0; i < nT; i++) {
    const v = [0, 1, 2].map((k) => {
      const j = m.triVerts[i * 3 + k] * S;
      return [P[j], P[j + 1], P[j + 2]];
    });
    const a = v[1].map((q, k) => q - v[0][k]);
    const b = v[2].map((q, k) => q - v[0][k]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(...n) || 1;
    for (const q of [n.map((e) => e / l), ...v]) for (const e of q) (buf.writeFloatLE(e, o), (o += 4));
    o += 2;
  }
  writeFileSync(path, buf);
}

const checks: string[] = [];
export let failures = 0;
export function check(ok: boolean, what: string) {
  if (!ok) failures++;
  checks.push(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
}
export function dims(s: Solid) {
  const b = s.boundingBox();
  return [0, 1, 2].map((i) => b.max[i] - b.min[i]) as V3;
}
/** Exports one printable part after checking it is a single watertight body that fits the bed. */
export function exportPart(path: string, s: Solid, bed = 220, bodies = 1) {
  const raw = s.simplify(0.004);
  const c = raw.translate([0, 0, -raw.boundingBox().min[2]]);
  const d = dims(c);
  const n = c.decompose().length;
  check(String(c.status()) === 'NoError' && c.volume() > 0, `${path}: watertight solid`);
  check(n === bodies, `${path}: ${n} separate ${n === 1 ? 'body' : 'bodies'} (expected ${bodies})`);
  check(d[0] <= bed && d[1] <= bed, `${path}: ${d.map((v) => v.toFixed(1)).join(' x ')} mm fits a ${bed} mm bed`);
  check(Math.abs(c.boundingBox().min[2]) < 1e-3, `${path}: sits on the bed`);
  writeStl(path, c);
}
export function finish() {
  console.log(checks.join('\n'));
  if (failures) {
    console.error(`${failures} check(s) failed`);
    process.exit(1);
  }
}
