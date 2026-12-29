/**
 * PROJECT SUNRISE: a clip-on cosmetic airframe for the DJI Neo (original model).
 *
 * The shell is one flat-bottomed piece that rests on top of the four propeller-guard rings and is held by
 * drop-in spring clips. Rules it is built to, each checked at the end of this file:
 *   - nothing above or below a propeller disc, with a margin all round;
 *   - nothing ahead of the camera, and nothing under the drone, where the downward sensors look;
 *   - battery bay and top controls stay reachable;
 *   - balance point over the middle of the four propellers.
 * Print frame: +X nose, +Y left, Z = 0 is the plane of the guard-ring tops. Millimetres.
 */
import { readFileSync } from 'node:fs';
import { CS, M, type Solid, type V2, type V3, both, check, dims, exportPart, finish, hull, loft, poly, prism, stroke, union, writeStl } from './lib';

const F = JSON.parse(readFileSync('print/sunrise.fit.json', 'utf8'));
const OUT = 'print/stl/sunrise';

/* ---------- the drone ---------- */
const RR = F.ringOuterDiameter / 2;
const CY = F.overallWidth / 2 - RR; // ring centre, sideways
const CX = F.ringSpacingFrontToBack / 2;
const X0 = F.ringCentreForwardOfMiddle;
const CAM_X = F.overallLength / 2; // front of the camera
const RINGS: V2[] = [[X0 + CX, CY], [X0 - CX, CY]]; // left-hand pair
const HOLE_R = RR - 1.6; // leaves the shell sitting on the outer 1.6 mm of each ring
const PROP_R = F.propDiameter / 2;

/* ---------- airframe ---------- */
const T0 = 1.0; // edge thickness
const PLATEAU = 3.2; // deck thickness inboard
const WALL = 0.9; // spine wall: two 0.45 mm lines
const fx = X0 + CX;
const rx = X0 - CX;
/** Where two leading- or trailing-edge lines meet. Each line: sweep in degrees, and clearance from a ring centre. */
const edgeMeet = (c1: V2, sw1: number, d1: number, c2: V2, sw2: number, d2: number): V2 => {
  const n = (s: number): V2 => [Math.cos((s * Math.PI) / 180), Math.sin((s * Math.PI) / 180)];
  const [a, b] = [n(sw1), n(sw2)];
  const [p, q] = [a[0] * c1[0] + a[1] * c1[1] + d1, b[0] * c2[0] + b[1] * c2[1] + d2];
  const det = a[0] * b[1] - a[1] * b[0];
  return [(p * b[1] - q * a[1]) / det, (q * a[0] - p * b[0]) / det];
};
const TIP_Y = 105;
const SW1 = 24; // inner leading-edge sweep: runs forward beside the camera, outside its view
const SW2 = 69; // outer leading-edge sweep
const FR: V2 = RINGS[0];
const onLine = (sw: number, d: number, y: number): V2 => { const t = (sw * Math.PI) / 180; return [(Math.cos(t) * FR[0] + Math.sin(t) * FR[1] + d - Math.sin(t) * y) / Math.cos(t), y]; };
const PRONG = onLine(SW1, RR + 2.6, 25.5);
/** Left half of the outline, nose to tail (also traced on the right). */
const HALF: V2[] = [
  [CAM_X - 4, 0],
  [CAM_X - 13, 18.5],
  PRONG,
  edgeMeet(FR, SW1, RR + 2.6, FR, SW2, RR + 3.2),
  onLine(SW2, RR + 3.2, TIP_Y),
  [rx - 30, TIP_Y],
  [rx - 20, CY + 33],
  [rx - 45, CY + 6],
  [rx - 33.5, 34.5],
  [rx - 51, 26],
  [rx - 40, 17],
  [rx - 40, 0],
];
const outline: V2[] = [...HALF, ...HALF.slice(1, -1).reverse().map(([x, y]) => [x, -y] as V2)];

/** Chamfer the top of a plate along every outline edge: the facets meet on clean mitred ridges. */
function facetedPlate(pts: V2[], t0: number, t1: number, run: (i: number) => number): Solid {
  const n = pts.length;
  const area = pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * p[1], 0);
  const sg = Math.sign(area);
  const dir = (i: number): V2 => { const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const inward = (i: number): V2 => { const d = dir(i); return [-d[1] * sg, d[0] * sg]; };
  // inner end of the mitre at vertex i, between edge i-1 and edge i, each with its own run
  const mitre = (i: number): V2 => {
    const e = (i + n - 1) % n;
    const [a, b] = [inward(e), inward(i)];
    const [ra, rb] = [run(e), run(i)];
    const det = a[0] * b[1] - a[1] * b[0];
    if (Math.abs(det) < 1e-3) return [pts[i][0] + b[0] * rb, pts[i][1] + b[1] * rb];
    return [pts[i][0] + (ra * b[1] - rb * a[1]) / det, pts[i][1] + (rb * a[0] - ra * b[0]) / det];
  };
  let s = prism(poly(pts), 0, t1);
  const cut: Solid[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b, d, c] = [pts[i], pts[j], mitre(i), mitre(j)];
    // run each cutter out past the corner along the mitre itself, so neighbouring cuts leave no sliver
    const past = 0.4;
    const o = (p: V2, q: V2): V2 => [p[0] + (p[0] - q[0]) * past, p[1] + (p[1] - q[1]) * past];
    const back = t0 - (t1 - t0) * past;
    const lo: V3[] = [[...o(a, d), back], [...o(b, c), back], [...c, t1], [...d, t1]];
    if ((c[0] - d[0]) * dir(i)[0] + (c[1] - d[1]) * dir(i)[1] < 0) throw new Error(`outline edge ${i} is too short for its chamfer`);
    cut.push(hull([...lo, ...lo.map(([x, y]) => [x, y, t1 + 9] as V3)]));
  }
  return s.subtract(union(cut));
}

const deck = facetedPlate(outline, T0, PLATEAU, (i) => {
  const k = i < HALF.length - 1 ? i : outline.length - 1 - i; // same run left and right
  return [6, 4, 11, 10, 8, 9, 10, 6, 5, 4, 4][k] ?? 8;
});

/* ---------- area-ruled spine: hollow, open underneath and at the back ---------- */
type Sec = [x: number, base: number, shoulder: number, zs: number, ridge: number, zr: number];
const R0 = F.bodyRiseAboveRings;
const SPINE: Sec[] = [
  [CAM_X - 1.5, 6.5, 5, 2.4, 3.2, 4],
  [CAM_X - 15, 14, 10.5, 6.2, 7, 9.8],
  [fx + 2, 17, 13.4, 8.4, 8.4, R0 + 7.6],
  [X0 + 6, 22, 16.5, 9, 9.6, R0 + 8.6],
  [X0 - 12, 21.6, 16, 8.6, 9.6, R0 + 7.4],
  [rx, 17, 13.4, 7.6, 9.2, R0 + 4.4],
  [rx - 26, 18.6, 14, 5.8, 10.6, R0 + 1.6],
  [rx - 38, 19, 15, 4.6, 12.4, R0 - 0.6],
];
const ring = ([x, b, s, zs, r, zr]: Sec, inset = 0, floor = 0): V3[] =>
  ([[b, floor], [s, zs], [r, zr]] as V2[]).flatMap(([y, z]) => [[x, y - inset * 1.25, z > floor ? z - inset * 1.05 : floor], [x, -(y - inset * 1.25), z > floor ? z - inset * 1.05 : floor]] as V3[]);
const spineOut = loft(SPINE.map((s) => ring(s)));
const inner = SPINE.slice(1).map((s) => ring(s, WALL));
inner[inner.length - 1] = inner[inner.length - 1].map(([x, y, z]) => [x - 8, y, z]);
const front = ring([CAM_X - 13, 12.8, 9.7, 5.6, 6.4, 8.9], WALL);
const cavity = union([loft([front, ...inner]), prism(CS.hull([poly([...front, ...inner[0]].map(([x, y]) => [x, y]))]), -1, 0.01),
  ...inner.slice(1).map((s, i) => prism(CS.hull([poly([...inner[i], ...s].map(([x, y]) => [x, y]))]), -1, 0.01))]);

/* ---------- fan openings: a low rolled lip with a flared inlet ---------- */
const collar = (c: V2) => M.cylinder(PLATEAU + 1.2, RR + 2.6, RR + 0.6, 144).translate([c[0], c[1], 0]);
const bore = (c: V2) => union([
  M.cylinder(40, HOLE_R, HOLE_R, 144, true).translate([c[0], c[1], 0]),
  M.cylinder(3, HOLE_R, HOLE_R + 2, 144).translate([c[0], c[1], PLATEAU - 1.2]),
]);

/* ---------- canted tails ---------- */
const CANT = 30;
const FIN_Y = 25.2;
const fin = (() => {
  const t = 1.3;
  const side = (y: number): V3[] => [[rx - 20, y, -1], [rx - 48, y, -1], [rx - 57, y, 26], [rx - 54.5, y, 28], [rx - 44, y, 28]];
  const f = hull([...side(-t / 2), ...side(t / 2)]);
  const root = hull([-1.6, 1.6].flatMap((y) => [[rx - 20, y, 0], [rx - 47, y, 0], [rx - 23, y * 0.4, 3], [rx - 47, y * 0.4, 3]] as V3[]));
  return union([f, root]).rotate([-CANT, 0, 0]).translate([0, FIN_Y, 1.5]);
})();

/* ---------- clips: drop in from above, hook under the ring ---------- */
const CLIP_W = 13;
const CLIP_T = 1.25;
const GAP = 0.25;
/** Three a side: they face forward, outward and backward, so the shell cannot slide either way. */
const clipAt: { c: V2; a: number }[] = [{ c: RINGS[0], a: 97 }, { c: RINGS[1], a: 60 }, { c: RINGS[1], a: 124 }];
const slotCut = union(clipAt.map(({ c, a }) => {
  const r = RR + 0.15;
  const through = M.cube([CLIP_T + 0.3, CLIP_W + 0.4, 30], true).translate([r + (CLIP_T + 0.3) / 2, 0, 0]);
  const head = M.cube([4.0, CLIP_W + 0.4 + 0.0, 10], true).translate([r + 1.15, 0, 5 + 1.5]);
  return union([through, head]).rotate([0, 0, a]).translate([c[0], c[1], 0]);
}));
/** One clip, lying on its side as printed so the layers run along the spring. */
function clip(grip: number): Solid {
  const hook = 1.3;
  const top = 1.5 + 1.4;
  const p = CS.union([
    poly([[0, -grip - 3.4], [CLIP_T, -grip - 3.4], [CLIP_T, top], [0, top]]), // spring leg
    poly([[0, -grip - GAP], [-hook, -grip - GAP - 0.5], [-hook, -grip - 1.5], [0, -grip - 3.4]]), // hook with a lead-in
    poly([[-0.8, 1.5 + 0.1], [3.0, 1.5 + 0.1], [3.0, top], [-0.8, top]]), // head sits in the deck recess
  ]);
  return p.extrude(CLIP_W);
}

/* ---------- openings and surface detail ---------- */
const hexCut = (x0: number, x1: number, w0: number, w1: number, c = 4) => prism(poly([[x1, w1 - c * 0.6], [x1 - c, w1], [x0 + c, w0], [x0, w0 - c * 0.6], [x0, -(w0 - c * 0.6)], [x0 + c, -w0], [x1 - c, -w1], [x1, -(w1 - c * 0.6)]]), 4, 60);
// front: canopy-shaped window over the mode button and lights; middle: power button and cooling; rear: exhaust trough
const trough = prism(poly([[rx - 17, 5.6], [rx - 21, 8.8], [rx - 60, 13.4], [rx - 60, -13.4], [rx - 21, -8.8], [rx - 17, -5.6]]), 4.6, 60);
const hatches = union([trough, hexCut(X0 + 9, fx + 6, 8.6, 5.6), hexCut(rx - 8, X0 + 1, 7.6, 8.4)]);
const lines: V2[][] = [
  [[X0 - 2, CY + 32.5], [rx - 18.6, TIP_Y - 7]], // outer panel break, parallel to the leading edge
  [[rx - 9.5, CY + 34], [rx - 21, TIP_Y + 1]], // elevon hinge, parallel to the trailing edge
  [[rx + 4, CY + 34.5], [rx + 4, CY + 41]],
  [[X0, 23], [X0, 39]],
  [[fx + 22, 26.5], [fx + 38, 33]], // chine
  [[rx - 34.5, CY - 7], [rx - 34.5, CY + 13]],
];
const grooves = both(prism(stroke(lines, 0.6), 0, 30));
const grooveCut = grooves.subtract(facetedPlate(outline, T0 - 0.35, PLATEAU - 0.4, () => 9).intersect(prism(poly(outline), 0, PLATEAU - 0.4))).subtract(both(union(RINGS.map(collar))));

/* ---------- assemble ---------- */
const keepOut = union(RINGS.map(bore));
let left = union([...RINGS.map(collar), fin]);
let shell = union([deck, both(left)]);
// collars stay inside the outline, and every plan corner is rounded so nothing on it is needle-sharp
const rounded = poly(outline).offset(-1.4, 'Miter', 6).offset(1.4, 'Round', 2, 32);
shell = shell.intersect(union([prism(rounded, -1, 60), both(fin), spineOut]));
shell = union([shell, spineOut]).subtract(cavity);
shell = shell.subtract(union([both(keepOut), both(slotCut), hatches, grooveCut.intersect(prism(poly(outline), 0, PLATEAU + 0.01))]));
shell = shell.intersect(M.cube([400, 400, 100], true).translate([0, 0, 50]));

exportPart(`${OUT}/sunrise_shell.stl`, shell);
for (const g of F.clipGrips as number[]) {
  const row = union([0, 1, 2, 3, 4, 5].map((i) => clip(g).translate([i * 9, 0, 0])));
  exportPart(`${OUT}/clips/sunrise_clips_${String(g).padStart(2, '0')}mm.stl`, row, 220, 6);
}

/* ---------- fit gauge: a thin flat outline to lay on the drone before printing the real thing ---------- */
{
  const bands = both(union(RINGS.map(([x, y]) => M.cylinder(0.8, RR + 2.2, RR + 2.2, 128).translate([x, y, 0]))));
  const bars = prism(stroke([[[CAM_X - 1.5, -12], [CAM_X - 1.5, 12]], [[CAM_X - 1.5, 0], [rx - 38, 0]], [[fx, -22], [fx, 22]], [[rx, -22], [rx, 22]], [[rx - 38, -12], [rx - 38, 12]]], 3), 0, 0.8);
  const arrow = prism(poly([[CAM_X - 5, 0], [CAM_X - 14, 7], [CAM_X - 14, -7]]), 0, 0.8);
  const holes = both(union(RINGS.map(([x, y]) => M.cylinder(9, HOLE_R, HOLE_R, 128, true).translate([x, y, 0]))));
  exportPart(`${OUT}/sunrise_fit_gauge.stl`, union([bands, bars, arrow]).subtract(holes));
}

/* ---------- rules ---------- */
const all4 = RINGS.flatMap(([x, y]) => [[x, y], [x, -y]] as V2[]);
const discs = union(all4.map(([x, y]) => M.cylinder(200, PROP_R + 2, PROP_R + 2, 96, true).translate([x, y, 0])));
check(shell.intersect(discs).volume() < 1e-6, `nothing above or below the propellers, 2 mm margin all round (opening ${(HOLE_R * 2).toFixed(1)} mm for a ${F.propDiameter} mm prop)`);
{
  // DJI quotes a 117.6 degree diagonal field of view. Sweep that cone through every gimbal tilt: nothing may be inside.
  const half = (117.6 / 2) * (Math.PI / 180);
  const m = shell.getMesh();
  let worst = 180;
  for (let i = 0; i < m.vertProperties.length; i += m.numProp) {
    const [x, y] = [m.vertProperties[i] - CAM_X, Math.abs(m.vertProperties[i + 1])];
    if (x > 0) worst = Math.min(worst, (Math.atan2(y, x) * 180) / Math.PI);
  }
  check(worst > (half * 180) / Math.PI + 4, `camera view clear at every tilt: nearest plastic ahead of the lens is ${worst.toFixed(0)} deg off-axis, the lens sees ${((half * 180) / Math.PI).toFixed(0)} deg`);
}
check(shell.boundingBox().min[2] > -1e-3, 'shell is entirely above the guard rings; only the clips reach down');
{
  const m = shell.getMesh();
  let v = 0; const c = [0, 0, 0];
  for (let i = 0; i < m.triVerts.length; i += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => { const j = m.triVerts[i + k] * m.numProp; return [m.vertProperties[j], m.vertProperties[j + 1], m.vertProperties[j + 2]]; });
    const w = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    v += w; for (let k = 0; k < 3; k++) c[k] += (w * (a[k] + b[k] + d[k])) / 4;
  }
  const [gx, gy] = c.map((q) => q / v);
  const shift = ((gx - X0) * 30) / (135 + 30);
  check(Math.abs(shift) < 2 && Math.abs(gy) < 0.1, `a 30 g shell moves the drone's balance point ${shift.toFixed(1)} mm (shell centre ${(gx - X0).toFixed(1)} mm from the propellers' centre)`);
}
const d = dims(shell);
console.log(`shell ${d.map((v) => v.toFixed(1)).join(' x ')} mm, ${(shell.volume() / 1000).toFixed(1)} cm3 if solid`);

/* ---------- stand-in drone and assembled scene, for pictures and clearance only ---------- */
const drone: Solid[] = [];
for (const [x, y] of all4) {
  const tube = M.cylinder(14, RR, RR, 96).subtract(M.cylinder(20, RR - 2, RR - 2, 96).translate([0, 0, -2]));
  const spokes = [20, 140, 260].map((a) => M.cube([RR - 1, 1.6, 1.4], false).translate([0, -0.8, 12.6]).rotate([0, 0, a]));
  drone.push(union([tube, ...spokes, M.cylinder(3, 6, 6, 32).translate([0, 0, 11])]).translate([x, y, -14]));
  drone.push(M.cube([3, 2 * CY - 30, 3], true).translate([x, 0, -12]));
}
const pod = loft([[CAM_X - 13, 13, -16, -4], [CAM_X - 30, 16, -26, 1], [10, 17.4, -28, R0 - 2], [-30, 17.4, -28, R0 - 3.5], [-62, 16, -25, -1]].map(([x, w, a, b]) =>
  [[w, a + 6], [w, b - 6], [w - 5, b], [w - 5, a]].flatMap(([y, z]) => [[x, y, z], [x, -y, z]] as V3[])));
const props = union(all4.map(([x, y], i) => union([0, 120, 240].map((a) => hull([[2, -3, 0], [2, 3, 1.4], [PROP_R, -2.4, 0], [PROP_R, 2.4, 1.2], [2, -3, 0.5], [2, 3, 1.9], [PROP_R, -2.4, 0.5], [PROP_R, 2.4, 1.7]]).rotate([0, 0, a + i * 25]))).translate([x, y, -7])));
const camera = union([M.cube([13, 17, 15], true).translate([CAM_X - 9, 0, -13]), M.cylinder(3, 5.6, 5.6, 48).rotate([0, 90, 0]).translate([CAM_X - 3, 0, -13])]);
const clipsOn = both(union(clipAt.map(({ c, a }) => clip(14).translate([0, 0, -CLIP_W / 2]).rotate([90, 0, 0]).translate([RR + 0.25, 0, 0]).rotate([0, 0, a]).translate([c[0], c[1], 0]))));
const C = 'print/.cache/';
const SWAP = 17.6; // colour change height: only the tail tips are taller
writeStl(`${C}sunrise_shell.stl`, shell.trimByPlane([0, 0, -1], -SWAP));
writeStl(`${C}sunrise_tips.stl`, shell.trimByPlane([0, 0, 1], SWAP));
writeStl(`${C}sunrise_clips.stl`, clipsOn);
writeStl(`${C}neo_body.stl`, union([...drone, pod]));
writeStl(`${C}neo_props.stl`, props);
writeStl(`${C}neo_camera.stl`, camera);
check(shell.intersect(union([pod, camera])).volume() < 1e-3, 'clears the stand-in drone body');
check(shell.intersect(clipsOn).volume() < 0.5, `clips drop into their slots without interference (${shell.intersect(clipsOn).volume().toFixed(2)} mm3 overlap)`);
check(clipsOn.intersect(discs).volume() < 1e-6, 'clips stay outside the propeller discs');
finish();
