/**
 * CX-7 NIGHTFALL: static display model for 3D printing.
 * Exterior only. The outer shape is sampled from the same mould-line functions as the viewer
 * (src/aircraft/geometry/airframe.ts), so the print and the website are the same aircraft.
 */
import {
  FAIRING_TAIL_X, HALF_SPAN, HINGE_S, NOSE_X, ROOT_Z, TAIL_X, TIP_Z, X_AFT, X_FWD,
  camber, chord, droop, fairingPoint, fairingRise, fairingWidth, hLo, hUp, lerp, smoothstep, xLE, zBody,
} from '../src/aircraft/geometry/airframe';
import { CS, M, type Solid, type V2, type V3, check, dims, exportPart, finish, gridSolid, hull, lettering, prism, stroke, union, writeStl } from './lib';

const SCALE = Number(process.env.SCALE ?? 80); // 1:80
const K = 1000 / SCALE; // mm per metre
const BED = SCALE >= 80 ? 220 : 256;
const OUT = SCALE === 80 ? 'print/stl/nightfall' : `print/stl/nightfall_1-${SCALE}`;

const EDGE = 0.5; // half-thickness left at the knife edges, mm
const GROOVE = 0.4; // panel-line depth, mm
const LINE = 0.55; // panel-line width, mm

const mid = (x: number, z: number) => (droop(z) + camber(x)) * K;
/** Mould-line height in mm, never thinner than EDGE, optionally sunk by a groove depth. */
function skin(x: number, z: number, up: boolean, sink = 0): number {
  const m = mid(x, z);
  const h = (up ? hUp(x, z) : hLo(x, z)) * K - m;
  const t = Math.hypot(h, EDGE);
  const d = Math.min(sink, 0.45 * t);
  return up ? m + t - d : m - t + d;
}

/* ---------- airframe body ---------- */
const zs: number[] = [];
{
  const knots = [0, 0.95, 1.2, ROOT_Z - 0.1, 2.7, 5.3, TIP_Z, HALF_SPAN];
  const n = [34, 8, 26, 8, 38, 34, 14];
  knots.slice(0, -1).forEach((a, i) => {
    for (let k = 0; k < n[i]; k++) zs.push(i === 0 ? knots[1] * Math.pow(k / n[0], 1.3) : lerp(a, knots[i + 1], k / n[i]));
  });
  zs.push(HALF_SPAN);
}
const zAll = [...zs.slice(1).reverse().map((z) => -z), ...zs];
const NS = 130;
const sAt = (j: number) => {
  const t = j / NS;
  return lerp(t, 0.5 - 0.5 * Math.cos(Math.PI * t), 0.6);
};
function body(sink: number): Solid {
  const at = (i: number, j: number, up: boolean): V3 => {
    const z = zAll[i];
    const x = xLE(z) - sAt(j) * chord(z);
    return [x * K, -z * K, skin(x, z, up, sink)];
  };
  return gridSolid(zAll.length - 1, NS, (i, j) => at(i, j, true), (i, j) => at(i, j, false));
}
function fairing(sink: number): Solid {
  const NU = 90;
  const NV = 48;
  const p = (i: number, j: number) => fairingPoint(i / NU, Math.sin(((j / NV) * 2 - 1) * (Math.PI / 2)));
  return gridSolid(
    NU, NV,
    (i, j) => { const [x, y, z] = p(i, j); return [x * K, -z * K, y * K + EDGE * 0.6 - sink]; },
    (i, j) => { const [x, , z] = p(i, j); return [x * K, -z * K, (hUp(x, z) - 0.25) * K]; },
  );
}

/* ---------- inlet and exhaust recesses ---------- */
const WALL = 0.085;
const inlet = gridSolid(
  30, 40,
  (i, j) => {
    const v = Math.sin(((j / 40) * 2 - 1) * (Math.PI / 2));
    const x = lerp(X_FWD - 0.95, X_FWD + 0.7, i / 30);
    const z = v * (fairingWidth(X_FWD) - WALL);
    const open = smoothstep(X_FWD - 0.95, X_FWD - 0.1, x);
    const roof = Math.max(0.02, (fairingRise(1) - WALL * 0.6) * Math.pow(Math.max(0, 1 - v * v), 1.0) * open);
    return [x * K, -z * K, (hUp(Math.min(x, X_FWD + 0.4), z) + roof + (x > X_FWD + 0.31 ? 0.5 : 0)) * K + EDGE];
  },
  (i, j) => {
    const v = Math.sin(((j / 40) * 2 - 1) * (Math.PI / 2));
    const x = lerp(X_FWD - 0.95, X_FWD + 0.7, i / 30);
    const z = v * (fairingWidth(X_FWD) - WALL);
    // floor: flush with the skin ahead of the lip, dipping slightly inside so the mouth reads dark
    return [x * K, -z * K, skin(x, z, true) - 0.09 * K * (1 - v * v) * (1 - smoothstep(X_FWD - 0.1, X_FWD + 0.35, x)) + 0.02];
  },
);
const slotPts: V3[] = [];
const yTail = ((hUp(TAIL_X, 0) + hLo(TAIL_X, 0)) / 2) * K;
for (const [x, k] of [[TAIL_X - 0.2, 1], [TAIL_X + 0.42, 0.86]])
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    const s = Math.sin(a);
    slotPts.push([x * K, 0.68 * k * Math.cos(a) * K, yTail + Math.sign(s) * Math.sqrt(Math.abs(s)) * 0.088 * k * K]);
  }
const exhaust = hull(slotPts);

/* ---------- panel lines (plan view, in metres: [x, z]) ---------- */
type L = V2[];
const across = (x: number): L => { const w = zBody(x); return Array.from({ length: 31 }, (_, i) => [x, lerp(-w, w, i / 30)] as V2); };
const alongSpan = (sg: number, s: number, a: number, b: number): L => Array.from({ length: 25 }, (_, i) => { const z = lerp(a, b, i / 24); return [xLE(z) - s * chord(z), sg * z] as V2; });
const alongChord = (sg: number, z: number, a: number, b: number): L => Array.from({ length: 17 }, (_, i) => [xLE(z) - lerp(a, b, i / 16) * chord(z), sg * z] as V2);
const rect = (x0: number, x1: number, z0: number, z1: number, c = 0.09): L =>
  [[x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c], [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c], [x0 + c, z0]];

const besideFairing = (x: number): L[] => [-1, 1].map((sg) => [[x, sg * (fairingWidth(x) + 0.02)], [x, sg * zBody(x)]] as V2[]);
const upper: L[] = [across(X_FWD), ...besideFairing(X_AFT), across(5.2)];
const lower: L[] = [across(X_FWD), across(X_AFT), across(5.2)];
const hinges: L[] = [];
for (const sg of [-1, 1]) {
  for (const set of [upper, lower]) {
    set.push(alongChord(sg, ROOT_Z, 0, 1), alongSpan(sg, 0.12, ROOT_Z, TIP_Z), alongSpan(sg, 0.55, ROOT_Z + 0.4, TIP_Z - 0.4));
    set.push(alongChord(sg, 4.6, 0.12, HINGE_S), alongChord(sg, 6.2, 0.12, HINGE_S), alongChord(sg, TIP_Z, 0, 1));
  }
  for (const [a, b] of [[3.0, 4.8], [5.5, 7.4]]) hinges.push(alongSpan(sg, HINGE_S, a, b), alongChord(sg, a, HINGE_S, 1), alongChord(sg, b, HINGE_S, 1));
  upper.push(Array.from({ length: 41 }, (_, i) => { const x = lerp(FAIRING_TAIL_X, X_FWD, i / 40); return [x, sg * (fairingWidth(x) + 0.02)] as V2; }));
  lower.push(rect(-2.3, -0.9, Math.min(sg * 1.62, sg * 2.2), Math.max(sg * 1.62, sg * 2.2)));
}
upper.push(rect(2.75, 3.7, -0.42, 0.42), rect(4.0, 4.6, -0.3, 0.3), rect(-0.15, 1.15, 0.98, 1.48), rect(-0.15, 1.15, -1.48, -0.98));
upper.push(rect(-4.1, -3.0, 0.98, 1.46), rect(-4.1, -3.0, -1.46, -0.98), rect(-0.6, 0.7, -2.25, -1.85));
{
  const u = (t: number) => lerp(FAIRING_TAIL_X, X_FWD, t);
  upper.push(rect(u(0.3), u(0.55), -0.34, 0.34));
}
const BAY = { x0: -1.2, x1: 1.8, z: 0.6 }; // as in src/aircraft/parts.ts
lower.push(rect(BAY.x0, BAY.x1, -BAY.z, BAY.z), [[BAY.x0, 0], [BAY.x1, 0]], rect(4.3, 5.2, -0.22, 0.22));
{
  const hex: L = Array.from({ length: 7 }, (_, k) => [3.45 + Math.cos((k / 6) * 2 * Math.PI) * 0.2, Math.sin((k / 6) * 2 * Math.PI) * 0.2] as V2);
  lower.push(hex);
}
const toPlan = (ls: L[]): V2[][] => ls.map((l) => l.map(([x, z]) => [x * K, -z * K] as V2));
/** Lettering lying on the wing, read from behind the aircraft. */
const SWEEP = (Math.atan2(xLE(ROOT_Z) - xLE(TIP_Z), TIP_Z - ROOT_Z) * 180) / Math.PI;
const wingText = (t: string, s: number, z: number, h: number) =>
  lettering(t, h * K, 0.6).rotate(-90 - Math.sign(z) * SWEEP).translate([(xLE(z) - s * chord(z)) * K, -z * K]);

const plan = (ls: L[]) => CS.union([stroke(toPlan(ls), LINE), stroke(toPlan(hinges), LINE * 1.3)]);
const upPlan = CS.union([plan(upper), wingText('CORVANE', 0.29, -5.4, 0.27), wingText('CX-7', 0.29, 5.4, 0.27)]);

/* ---------- assemble ---------- */
const BIG = 200;
const solid = union([body(0), fairing(0)]).subtract(union([inlet, exhaust]));
const sunk = union([body(GROOVE), fairing(GROOVE)]);
const seat = gridSolid(80, 80, (i, j) => { const x = lerp(-7, 7.5, i / 80), z = lerp(-8.5, 8.5, j / 80); return [x * K, -z * K, BIG]; }, (i, j) => { const x = lerp(-7, 7.5, i / 80), z = lerp(-8.5, 8.5, j / 80); return [x * K, -z * K, mid(x, z)]; });
const upCut = prism(upPlan, -BIG / 4, BIG / 4).intersect(seat).subtract(sunk);
const loCut = prism(plan(lower), -BIG / 4, BIG / 4).subtract(seat).subtract(sunk);
// stand socket on the bay-door centreline, close to the centre of volume
const SOCK = { x: -0.4 * K, w: 9, d: 4.6, h: 5.2 };
const belly = hLo(-0.4, 0) * K;
const socket = M.cube([SOCK.w, SOCK.d, SOCK.h + 5], true).translate([SOCK.x, 0, belly + SOCK.h - (SOCK.h + 5) / 2]);
const model = solid.subtract(union([upCut, loCut, socket]));

/* ---------- printable halves: split on the wing reference plane, joined with filament pins ---------- */
const pins: V2[] = [[4.6 * K, 0], [-4.6 * K, 0], [-0.4 * K, 2.0 * K], [-0.4 * K, -2.0 * K]];
const PIN = 4 * (80 / SCALE); // full length, half in each part
const pinHoles = union(pins.map(([x, y]) => M.cylinder(PIN, 1.0, 1.0, 24, true).translate([x, y, 0])));
const cutHalf = model.subtract(pinHoles);
// keep only the main body of each half: slivers thinner than a print line are left out
const biggest = (s: Solid) => s.decompose().sort((a, b) => b.volume() - a.volume())[0];
const top = biggest(cutHalf.trimByPlane([0, 0, 1], 0));
const bot = biggest(cutHalf.trimByPlane([0, 0, -1], 0)).rotate([180, 0, 0]);

/* ---------- desk stand ---------- */
const PITCH = 9;
const BANK = -14;
const H = 62;
function stand(): Solid {
  const foot = (g: number, z: number): V3[] => ([[46, 0], [22, 24], [-34, 30], [-44, 18], [-44, -18], [-34, -30], [22, -24]] as V2[]).map(([x, y]) => [x - Math.sign(x) * g, y - Math.sign(y) * g, z]);
  const base = hull([...foot(0, 0), ...foot(0, 2.4), ...foot(3, 5)]);
  const tilt = (s: Solid) => s.rotate([BANK, -PITCH, 0]).translate([-4, 0, H]);
  const cap = tilt(M.cube([15, 9, 0.4], true));
  const capPts: V3[] = [];
  const cm = cap.getMesh();
  for (let i = 0; i < cm.vertProperties.length; i += cm.numProp) capPts.push([cm.vertProperties[i], cm.vertProperties[i + 1], cm.vertProperties[i + 2]]);
  const post = hull([...([[4, 0], [-10, 9], [-34, 7], [-34, -7], [-10, -9]] as V2[]).map(([x, y]) => [x, y, 4.5] as V3), ...capPts]);
  const peg = tilt(M.cube([SOCK.w - 0.35, SOCK.d - 0.35, SOCK.h - 0.4 + 1], true).translate([0, 0, (SOCK.h - 0.4) / 2 - 0.5]));
  const name = prism(lettering('NIGHTFALL', 4.4, 0.8).rotate(90).translate([19, 0]), 4.4, 6);
  return union([base, post, peg]).subtract(name);
}
const st = stand();

const onBed = (s: Solid) => s.translate([0, 0, -s.boundingBox().min[2]]);
exportPart(`${OUT}/nightfall_top_half.stl`, onBed(top), BED);
exportPart(`${OUT}/nightfall_bottom_half.stl`, onBed(bot), BED);
exportPart(`${OUT}/nightfall_one_piece.stl`, onBed(model), BED);
exportPart(`${OUT}/nightfall_stand.stl`, onBed(st), BED);

const [l, w, h] = dims(model);
check(Math.abs(l - (NOSE_X - TAIL_X) * K) < 0.6, `length ${l.toFixed(1)} mm = ${(NOSE_X - TAIL_X).toFixed(1)} m at 1:${SCALE}`);
check(Math.abs(w - 2 * HALF_SPAN * K) < 0.6, `span ${w.toFixed(1)} mm = ${(2 * HALF_SPAN).toFixed(1)} m at 1:${SCALE}`);
const around = union(pins.map(([x, y]) => M.cylinder(PIN + 1, 1.6, 1.6, 24, true).translate([x, y, 0])));
check(around.subtract(model).volume() < 1e-3, 'joining pins stay buried: at least 0.5 mm of skin over every hole');
const lost = model.volume() - (top.volume() + bot.volume()) - pinHoles.intersect(model).volume();
check(Math.abs(lost) < 60, `halves add up to the whole model (${lost.toFixed(1)} mm3 trimmed at the split)`);
console.log(`model ${l.toFixed(1)} x ${w.toFixed(1)} x ${h.toFixed(1)} mm, solid volume ${(model.volume() / 1000).toFixed(1)} cm3`);

/* ---------- assembled scene for the renders (not for printing) ---------- */
const place = (s: Solid) => s.translate([-SOCK.x, 0, -belly]).rotate([BANK, -PITCH, 0]).translate([-4, 0, H + 0.65]);
if (SCALE === 80) writeStl('print/.cache/nightfall_on_stand.stl', place(model));
if (SCALE === 80) writeStl('print/.cache/nightfall_stand.stl', st);
if (SCALE === 80) writeStl('print/.cache/nightfall_flat.stl', model);
finish();
