// Monument drawings: linework and a solid architectural study of Wat Arun.
// Procedural geometry shares native map depth; no external mesh or texture.
//
// Ported from PR #19 (cursor/wireframe-landmarks-c6d1), which was closed rather
// than merged. Two things changed, both because that branch predated this repo's
// current state:
//
//   - three.js resolves through the pinned import map (`import('three')`,
//     see index.html) instead of a second vendored copy at
//     /vendor/three.module.js. This repo does not vendor three; the massing and
//     heritage-forms layers both resolve through the map, and two unpinned
//     copies of a rendering library is one version bump away from silent drift.
//   - render() takes MapLibre 5+'s `args.defaultProjectionData.mainMatrix`.
//     The branch used the pre-5 signature `render(gl, matrix)`, which on 6.4.1
//     receives the args object instead of a matrix — it installs cleanly and
//     draws nothing.
//
// The models are static, so render() never asks the map to repaint.

import {
  PALETTE,
  WIRE_LANDMARKS,
  buildAll,
  detailForViewport,
} from "./wireframe-geometry.js";
import { composeProjection } from './custom-layer-matrix.js';
import { ARUN_SURFACE_CHANGE } from "./wat-arun-plan.js";

export const WIRE_LAYER_ID = "bkkx-wireframe-landmarks";

function setArunDrawn(map, drawn) {
  if (!!map.__bkkxArunDrawn === drawn) return;
  map.__bkkxArunDrawn = drawn;
  queueMicrotask(() => map.fire(ARUN_SURFACE_CHANGE));
}

let modulePromise = null;

function loadThree() {
  // Lazy, and through the same specifier every other 3D layer uses. Resolving
  // 'three' is what the import map is for; a hardcoded path silently opts out
  // of the pin, the integrity hash, and Dependabot at once.
  modulePromise ??= import("three").catch(error => {
    modulePromise = null;
    throw error;
  });
  return modulePromise;
}

export async function installWireframeLandmarks(map) {
  if (map.getLayer(WIRE_LAYER_ID)) {
    try { map.setLayoutProperty(WIRE_LAYER_ID, "visibility", "visible"); } catch { /* custom layer */ }
    return;
  }
  const THREE = await loadThree();
  if (map.getLayer(WIRE_LAYER_ID)) return;
  const width = map.getCanvas()?.clientWidth || window.innerWidth;
  const detail = detailForViewport(width);
  const models = buildAll(detail);
  const layer = createLayer(THREE, map, models, detail);
  map.addLayer(layer);
  map.triggerRepaint();
}

export function uninstallWireframeLandmarks(map) {
  if (map.__bkkxWireClick) {
    map.off("click", map.__bkkxWireClick);
    delete map.__bkkxWireClick;
  }
  delete map.__bkkxWireHit;
  delete map.__bkkxArunHit;
  if (map.__bkkxWirePopup) {
    map.__bkkxWirePopup.remove();
    delete map.__bkkxWirePopup;
  }
  if (map.getLayer(WIRE_LAYER_ID)) {
    try { map.removeLayer(WIRE_LAYER_ID); } catch { /* already gone */ }
  }
}

function nearestLandmark(lngLat, radiusOverride) {
  const lng = lngLat.lng ?? lngLat[0];
  const lat = lngLat.lat ?? lngLat[1];
  let best = null;
  let bestD = Infinity;
  for (const spec of WIRE_LANDMARKS) {
    const d = haversine(lat, lng, spec.lat, spec.lng);
    const limit = radiusOverride ?? spec.pickRadius;
    if (d <= limit && d < bestD) {
      best = spec;
      bestD = d;
    }
  }
  return best ? { spec: best, meters: bestD } : null;
}

function haversine(lat1, lng1, lat2, lng2) {
  const r = 6371000;
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

function popupFor(spec) {
  const card = document.createElement("div");
  card.className = "atlas-cctv-card atlas-landmark-card";
  const title = document.createElement("strong");
  title.textContent = spec.name;
  const thai = document.createElement("p");
  thai.textContent = spec.nameTh;
  thai.lang = "th";
  const note = document.createElement("p");
  note.textContent = spec.note;
  card.append(title, thai, note);
  const coord = document.createElement("p");
  coord.textContent = spec.coordSource;
  card.append(coord);
  const sources = [...(spec.sourceLinks ?? [])];
  if (spec.reference) sources.push({
    url: spec.reference.url,
    title: `${spec.reference.title} · ${spec.reference.author} · ${spec.reference.license}`,
  });
  for (const source of sources) {
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = source.title;
    card.append(link);
  }
  return card;
}

function createLayer(THREE, map, models, detail) {
  const origin = maplibregl.MercatorCoordinate.fromLngLat([100.497, 13.752], 0);
  const scale = origin.meterInMercatorCoordinateUnits();
  let segments = 0;

  const layer = {
    id: WIRE_LAYER_ID,
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      this.map = map;
      this.camera = new THREE.Camera();
      this.camera.matrixAutoUpdate = false;
      if ("projectionMatrixAutoUpdate" in this.camera) {
        this.camera.projectionMatrixAutoUpdate = false;
      }
      this.scene = new THREE.Scene();
      // Interpretive solid profiles reuse the drawing's credited dimensions.
      // These are not photogrammetry or surveyed conservation geometry.
      this.scene.add(new THREE.AmbientLight(0xffffff, 1.15));
      const sun = new THREE.DirectionalLight(0xffffff, 2.0);
      sun.position.set(0.6, 0.85, 0.45);
      this.scene.add(sun);
      const material = new THREE.LineBasicMaterial({
        color: PALETTE.ink,
        // depthTest true: heritage buildings render first (bottom of LAYER_STACK),
        // so wires are occluded by buildings behind them and draw over open space.
        // depthWrite false: labels/symbols drawn after still paint over wires.
        depthTest: true,
        depthWrite: false,
        transparent: false,
        toneMapped: false,
      });
      const root = new THREE.Group();
      let centralPrang;
      root.name = "landmarks";
      root.frustumCulled = false;
      for (const model of models) {
        const mc = maplibregl.MercatorCoordinate.fromLngLat([model.spec.lng, model.spec.lat], 0);
        const east = (mc.x - origin.x) / scale;
        const south = (mc.y - origin.y) / scale;
        // Wat Arun's offsets are already in local Mercator metres. Preserve
        // that scale at the source latitude; the other drawings stay as-is.
        const ratio = model.id === "arun" ? mc.meterInMercatorCoordinateUnits() / scale : 1;
        const placed = place(model.positions, east, south, model.spec.yaw, ratio);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(placed, 3));
        const lines = new THREE.LineSegments(geometry, material);
        lines.name = model.id;
        lines.frustumCulled = false;
        root.add(lines);
        if (model.solidPositions?.length) {
          const solid = new THREE.BufferGeometry();
          solid.setAttribute('position', new THREE.Float32BufferAttribute(place(model.solidPositions, east, south, model.spec.yaw, ratio), 3));
          solid.computeVertexNormals();
          const plaster = new THREE.Color(0xd9d2bc);
          const crown = new THREE.Color(0xb49a58);
          const colors = new Float32Array(model.solidPositions.length);
          for (let i = 0; i < colors.length; i += 9) {
            const finish = model.solidPositions[i + 1] >= model.spec.heightM * .873 - 1e-4 ? crown : plaster;
            for (let v = 0; v < 9; v += 3) finish.toArray(colors, i + v);
          }
          solid.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
          const finish = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
          const mesh = new THREE.Mesh(solid, finish);
          mesh.frustumCulled = false;
          root.add(mesh);
          if (model.id === "arun") centralPrang = mesh;
        }
        segments += model.segments;
      }
      this.scene.add(root);
      this.segments = segments;
      this.renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      this.renderer.autoClear = false;
      if (THREE.NoToneMapping !== undefined) this.renderer.toneMapping = THREE.NoToneMapping;
      if (THREE.SRGBColorSpace !== undefined) {
        try { this.renderer.outputColorSpace = THREE.SRGBColorSpace; } catch { /* shared context */ }
      }
      this.renderer.setPixelRatio(1);
      const canvas = map.getCanvas();
      this.renderer.setSize(canvas.width, canvas.height, false);

      // A click on the crown at high pitch unprojects to a street far beyond
      // the temple. Use the last rendered map projection to hit the volume.
      const raycast = new THREE.Raycaster();
      map.__bkkxArunHit = (point) => {
        if (!this.localFromClip || !centralPrang || !map.getLayer(WIRE_LAYER_ID) || map.getZoom() < 15) return false;
        const x = point.x / canvas.clientWidth * 2 - 1;
        const y = 1 - point.y / canvas.clientHeight * 2;
        const near = new THREE.Vector3(x, y, -1).applyMatrix4(this.localFromClip);
        const far = new THREE.Vector3(x, y, 1).applyMatrix4(this.localFromClip);
        raycast.set(near, far.sub(near).normalize());
        return raycast.intersectObject(centralPrang, false).length > 0;
      };
      const hit = (point) => {
        if (!map.getLayer(WIRE_LAYER_ID)) return null;
        const ll = map.unproject(point);
        return nearestLandmark(ll);
      };
      map.__bkkxWireHit = hit;
      map.__bkkxWireClick = (event) => {
        const owner = map.__atlasClickOwner?.(event);
        if (owner === "overlay") return;
        const arun = owner === "drawing";
        const found = arun
          ? { spec: models.find((model) => model.id === "arun").spec }
          : nearestLandmark(event.lngLat);
        if (!found) return;
        if (!arun && found.spec.id === "arun") return;
        if (map.__bkkxWirePopup) map.__bkkxWirePopup.remove();
        const location = arun ? [found.spec.lng, found.spec.lat] : event.lngLat;
        const card = popupFor(found.spec);
        const options = { className: "atlas-cctv-popup", maxWidth: "280px" };
        if (arun) {
          // Below the base when there's room: the source card should not
          // obscure the tower it explains. Fall back to MapLibre's fit rules.
          const below = canvas.clientHeight - map.project(location).y;
          const short = window.matchMedia("(max-width: 720px) and (max-height: 660px)").matches;
          const phone = window.matchMedia("(max-width: 720px)").matches;
          if (below >= (short ? 153 : phone ? 200 : 240)) options.anchor = "top";
          options.closeOnMove = true;
          options.focusAfterOpen = false;
          card.tabIndex = -1;
        }
        const popup = new maplibregl.Popup(options).setLngLat(location).setDOMContent(card).addTo(map);
        popup.getElement().addEventListener('keydown', event => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          popup.remove();
          canvas.focus({ preventScroll: true });
        });
        map.__bkkxWirePopup = popup;
        if (arun) card.focus({ preventScroll: true });
      };
      map.on("click", map.__bkkxWireClick);
      this.detail = detail;
      this.palette = PALETTE.ink;
    },
    render(gl, args) {
      // The scene is built in metres relative to `origin`, a fixed anchor north
      // of the monuments. composeProjection() bridges metres -> normalised
      // Mercator -> clip space. Do not substitute args.projectionMatrix here:
      // that is the camera's view-space frustum matrix, and a metre-scale scene
      // fed to it lands ten screen-widths off. See custom-layer-matrix.js.
      if (!this.renderer) return;
      const matrix = composeProjection(THREE, args, {
        x: origin.x,
        y: origin.y,
        z: origin.z,
        scale,
      });
      if (!matrix || gl.isContextLost()) {
        this.localFromClip = null;
        setArunDrawn(this.map, false);
        return;
      }
      this.camera.projectionMatrix = matrix;
      (this.localFromClip ??= new THREE.Matrix4()).copy(matrix).invert();
      const canvas = this.map.getCanvas();
      if (canvas.width !== this.renderer.domElement.width || canvas.height !== this.renderer.domElement.height) {
        this.renderer.setSize(canvas.width, canvas.height, false);
      }
      this.renderer.resetState();
      try {
        this.renderer.render(this.scene, this.camera);
      } catch (error) {
        setArunDrawn(this.map, false);
        this.localFromClip = null;
        console.warn("Monument drawings could not render; original buildings retained.", error);
        return;
      }
      setArunDrawn(this.map, true);
      if (!this.announced) {
        this.announced = true;
        const payload = {
          segments: this.segments,
          phone: !!this.detail?.phone,
          ink: PALETTE.ink,
          models: models.map((model) => model.id),
          solidTriangles: models.reduce((n, model) => n + (model.solidPositions?.length || 0) / 9, 0),
        };
        window.__bkkxWireReady = true;
        window.__bkkxWireStats = payload;
        window.dispatchEvent(new CustomEvent("bkkx-wireframes-ready", { detail: payload }));
      }
    },
    onRemove() {
      setArunDrawn(this.map, false);
      if (this.scene) {
        const materials = new Set();
        this.scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) materials.add(obj.material);
        });
        for (const material of materials) material.dispose();
      }
      if (this.renderer) {
        try { this.renderer.dispose(); } catch { /* map still owns the context */ }
      }
    },
  };
  return layer;
}

function place(positions, east, south, yaw, scale) {
  const out = new Float32Array(positions.length);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const xr = x * c - z * s;
    const zr = x * s + z * c;
    out[i] = east + xr * scale;
    out[i + 1] = y * scale;
    out[i + 2] = south + zr * scale;
  }
  return out;
}
