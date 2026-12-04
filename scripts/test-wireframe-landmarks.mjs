// The wireframe monuments, ported from PR #19.
//
// PR #19 was closed rather than merged: it added a second, unpinned copy of
// three.js at public/vendor/three.module.js and loaded it by hardcoded path,
// and it used the pre-MapLibre-5 custom-layer render signature. The geometry
// was worth keeping and came across unchanged; these tests hold the port to the
// two things that actually broke.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARUN_CENTER, ARUN_HEIGHT, ARUN_WAYS, arunFallbackFilter, arunLocalPoint } from '../public/wat-arun-plan.js';
import { LANDMARK_VIEWS, landmarkViewFor } from '../public/landmark-views.js';

import {
  PALETTE,
  WIRE_LANDMARKS,
  buildAll,
  buildLandmark,
  detailForViewport,
  segmentCount,
  boundsOf,
} from '../public/wireframe-geometry.js';

function containsOrTouches([x, z], ring) {
  let inside = false;
  for (const [i, [ax, az]] of ring.entries()) {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const cross = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    const along = (x - ax) * (x - bx) + (z - az) * (z - bz);
    if (Math.abs(cross) < 0.001 && along < 0.001) return true;
    if ((az > z) !== (bz > z) && x < ax + (z - az) * (bx - ax) / (bz - az)) inside = !inside;
  }
  return inside;
}

test('Wat Arun uses the same source plan for the close-up, base and four flat satellite rings', () => {
  assert.equal(LANDMARK_VIEWS['wat-arun'].center, ARUN_CENTER);
  assert.deepEqual(ARUN_WAYS.map(way => way.id), [23482275, 1148151954, 1148151955, 1148151956, 1148151957]);
  assert.equal(ARUN_HEIGHT, 67);
  const [central, ...satellites] = ARUN_WAYS.map(({ ring }) => ring.map(arunLocalPoint));
  for (const width of [390, 1440]) {
    const m = buildLandmark('arun', detailForViewport(width));
    assert.ok(m.solidPositions.length > 0);
    assert.equal(m.solidPositions.length % 9, 0);
    assert.ok(m.solidPositions.every(Number.isFinite));
    const box = boundsOf(m.solidPositions);
    assert.equal(box.min[1], 0);
    assert.equal(box.max[1], ARUN_HEIGHT);
    assert.ok(m.solidPositions.length / 9 < 2500);
    const base = new Set();
    for (let i = 0; i < m.solidPositions.length; i += 3) {
      const [x, y, z] = m.solidPositions.subarray(i, i + 3);
      assert.ok(containsOrTouches([x, z], central), `vertex escaped the central footprint: ${x}, ${z}`);
      if (y === 0) base.add(`${x.toFixed(4)},${z.toFixed(4)}`);
    }
    for (const [x, z] of central) assert.ok(base.has(`${x.toFixed(4)},${z.toFixed(4)}`));
    const expected = satellites.flatMap(ring => ring.flatMap(([x, z], i) => {
      const [nx, nz] = ring[(i + 1) % ring.length];
      return [x, .08, z, nx, .08, nz];
    }));
    assert.deepEqual(m.positions, Float32Array.from(expected), 'satellite locations must be the complete source rings');
  }
});

test('every landmark builds finite geometry at every level of detail', () => {
  for (const width of [390, 768, 1440, 2560]) {
    const detail = detailForViewport(width);
    assert.ok(detail.rows > 0 && detail.radial > 0, `detail for ${width}px is degenerate`);
    for (const spec of WIRE_LANDMARKS) {
      const model = buildLandmark(spec.id, detail);
      assert.ok(model.segments > 0, `${spec.id} drew nothing at ${width}px`);
      assert.equal(model.positions.length, model.segments * 6, `${spec.id}: segments and positions disagree`);
      assert.ok(model.positions.every(Number.isFinite), `${spec.id} produced a non-finite vertex`);
    }
  }
});

test('the set is complete and each landmark is placed in Bangkok', () => {
  assert.equal(WIRE_LANDMARKS.length, 8, 'the port carried eight landmarks');
  const ids = WIRE_LANDMARKS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'landmark ids must be unique');
  for (const spec of WIRE_LANDMARKS) {
    assert.ok(spec.lng > 100.4 && spec.lng < 100.6, `${spec.id} lng ${spec.lng} is not central Bangkok`);
    assert.ok(spec.lat > 13.6 && spec.lat < 13.85, `${spec.id} lat ${spec.lat} is not central Bangkok`);
    assert.ok(spec.name && spec.nameTh, `${spec.id} is missing a name in one language`);
    assert.ok(spec.heightM > 0, `${spec.id} has no height`);
  }
});

test('naming is honest: a wireframe is a drawing, not a survey', () => {
  for (const spec of WIRE_LANDMARKS) {
    // Every landmark carries a note saying what it is not. Checking for the
    // bare word "survey" flagged "Not a surveyed elevation" — a disclaimer read
    // as a claim. Strip the negations first, then look for a claim.
    const disclaimers = ['not a survey', 'unsurveyed', 'not surveyed', 'not measured',
      'not reconstructed', 'schematic', 'stylised', 'stylized', 'illustrative', 'not a reconstruction', 'not a scan'];
    const blob = disclaimers.reduce((t, d) => t.split(d).join(''), JSON.stringify(spec).toLowerCase());
    for (const banned of ['survey', 'measured', 'as-built', 'reconstructed', 'accurate', 'exact']) {
      assert.ok(!blob.includes(banned),
        `${spec.id} claims "${banned}" — these are procedural drawings, not a survey`);
    }
    assert.ok(spec.note && spec.note.length > 8, `${spec.id} carries no note saying what it is`);
    // Thai names are real Thai, not transliteration.
    assert.ok(/[฀-๿]/.test(spec.nameTh), `${spec.id} has no Thai script in nameTh`);
  }
});

test('detail scales down on small viewports rather than growing', () => {
  const phone = detailForViewport(390);
  const desktop = detailForViewport(1440);
  assert.ok(phone.rows <= desktop.rows, 'a phone must not get more geometry than a desktop');
  assert.ok(phone.radial <= desktop.radial, 'a phone must not get more radial segments');
  const phoneSegments = buildAll(phone).reduce((n, b) => n + b.segments, 0);
  const desktopSegments = buildAll(desktop).reduce((n, b) => n + b.segments, 0);
  assert.ok(phoneSegments <= desktopSegments, 'phone geometry must not exceed desktop');
});

test('the whole set stays cheap enough to build on a cold start', () => {
  const all = buildAll(detailForViewport(1440));
  const total = all.reduce((n, b) => n + b.segments, 0);
  assert.ok(total > 0);
  // Wireframe, not mesh: well under the tens of thousands of triangles that
  // cost an 84 ms stall before the heritage forms were chunked.
  assert.ok(total < 20000, `${total} segments is heavier than a wireframe should be`);
  for (const b of all) assert.equal(segmentCount(b.positions), b.segments);
});

test('Wat Arun keeps the skyline between desktop and phone and every face has area', () => {
  const { solidPositions: fine } = buildLandmark('arun', detailForViewport(1440));
  const { solidPositions: coarse } = buildLandmark('arun', detailForViewport(390));
  assert.equal(fine.length, coarse.length * 2);
  assert.deepEqual(boundsOf(fine), boundsOf(coarse));
  for (const mesh of [fine, coarse]) {
    for (let i = 0; i < mesh.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = mesh.subarray(i, i + 9);
      const u = [bx - ax, by - ay, bz - az];
      const v = [cx - ax, cy - ay, cz - az];
      assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]) > 0.00001,
        `degenerate Wat Arun face ${i / 9}`);
    }
  }
});

test('Wat Arun hands off only the observed generic prang and keeps the original filter when undrawn', () => {
  const base = ['>', ['get', 'render_height'], 0];
  assert.equal(arunFallbackFilter(base, false), base);
  assert.deepEqual(arunFallbackFilter(base, true), ['all', base, ['!', ['all',
    ['==', ['get', 'name'], 'พระปรางค์วัดอรุณ'],
    ['==', ['get', 'building'], 'temple'],
    ['==', ['get', 'render_height'], 14],
  ]]]);
});

test('short maps back away from Wat Arun without moving the source anchor', () => {
  assert.equal(landmarkViewFor('wat-arun', 307).zoom, 17);
  assert.equal(landmarkViewFor('wat-arun', 307).center, ARUN_CENTER);
  assert.equal(landmarkViewFor('wat-arun', 583), LANDMARK_VIEWS['wat-arun']);
  assert.equal(landmarkViewFor('grand-palace', 307), LANDMARK_VIEWS['grand-palace']);
});

test('the palette is the declared one, not a hardcoded literal elsewhere', () => {
  assert.match(PALETTE.ink, /^#[0-9a-f]{6}$/i);
  assert.match(PALETTE.field, /^#[0-9a-f]{6}$/i);
  assert.ok(PALETTE.ink.toLowerCase() !== PALETTE.field.toLowerCase(), 'ink and field must differ to be legible');
  assert.ok(PALETTE.url.startsWith('https://'), 'the palette credit must be a real reference');
});

test('the layer resolves three through the import map, never a vendored path', () => {
  const raw = readFileSync(new URL('../public/wireframe-landmarks.js', import.meta.url), 'utf8');
  // Strip comments first. The module's own header documents `import('three')` in
  // prose, and a whole-file scan flagged its documentation — the same way the CSP
  // guard once flagged its own explanation of why wasm-unsafe-eval is absent.
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const imports = [...src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
  for (const spec of imports) {
    assert.doesNotMatch(spec, /three.*\.module\.js$/,
      `import("${spec}") loads a second, unpinned copy of three.js`);
  }
  assert.ok(imports.includes('three'), 'the layer must load three lazily as a bare specifier');
});

test('the layer uses the MapLibre 6.4.1 render signature and the Mercator main matrix', () => {
  const src = readFileSync(new URL('../public/wireframe-landmarks.js', import.meta.url), 'utf8');
  // PR #19 shipped render(gl, matrix). On MapLibre 6 that receives the args
  // object instead of a matrix: the layer installs cleanly and draws nothing.
  assert.ok(/render\s*\(\s*gl\s*,\s*args\s*\)/.test(src), 'render() must take the args object');
  // The same failure has a second face. args.projectionMatrix is the camera's
  // view-space frustum matrix; the world matrix is
  // args.defaultProjectionData.mainMatrix. Feeding a metre-scale scene to the
  // frustum matrix puts every monument ten screen-widths off, and the layer
  // draws nothing at all.
  assert.match(src, /composeProjection\s*\(/,
    'render() must compose its projection through the shared helper');
  assert.doesNotMatch(src, /args\?\.projectionMatrix/,
    'args.projectionMatrix is a view-space frustum matrix, not the world matrix');
});
