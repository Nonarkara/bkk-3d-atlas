// © OpenStreetMap contributors, ODbL 1.0. [longitude, latitude], WGS84.
// From the BKKx 2026-08-17 OSM way snapshot; closing vertices omitted.
// "ele" is not building height. No satellite height is asserted by this plan.
export const ARUN_WAYS = [
  { id: 23482275, ring: [
    [100.4887351, 13.7437125], [100.4887953, 13.7438250],
    [100.4888549, 13.7438426], [100.4889197, 13.7438633],
    [100.4890355, 13.7438048], [100.4890556, 13.7437432],
    [100.4890750, 13.7436839], [100.4890148, 13.7435714],
    [100.4889545, 13.7435534], [100.4888904, 13.7435332],
    [100.4887745, 13.7435916], [100.4887556, 13.7436511],
  ] },
  { id: 1148151954, ring: [
    [100.4886219, 13.7438440], [100.4886109, 13.7438245],
    [100.4886232, 13.7437831], [100.4886434, 13.7437723],
    [100.4886861, 13.7437843], [100.4886971, 13.7438039],
    [100.4886848, 13.7438454], [100.4886646, 13.7438561],
  ] },
  { id: 1148151955, ring: [
    [100.4889914, 13.7439615], [100.4889802, 13.7439419],
    [100.4889927, 13.7439006], [100.4890129, 13.7438897],
    [100.4890555, 13.7439018], [100.4890666, 13.7439214],
    [100.4890541, 13.7439628], [100.4890339, 13.7439736],
  ] },
  { id: 1148151956, ring: [
    [100.4891151, 13.7436060], [100.4891040, 13.7435864],
    [100.4891164, 13.7435449], [100.4891365, 13.7435342],
    [100.4891792, 13.7435463], [100.4891902, 13.7435658],
    [100.4891779, 13.7436073], [100.4891577, 13.7436180],
  ] },
  { id: 1148151957, ring: [
    [100.4887497, 13.7434851], [100.4887386, 13.7434656],
    [100.4887510, 13.7434242], [100.4887711, 13.7434134],
    [100.4888138, 13.7434255], [100.4888248, 13.7434450],
    [100.4888125, 13.7434865], [100.4887923, 13.7434972],
  ] },
];

const central = ARUN_WAYS[0].ring;
export const ARUN_CENTER = [0, 1].map(axis =>
  central.reduce((sum, point) => sum + point[axis], 0) / central.length);
export const ARUN_HEIGHT = 67;
export const ARUN_HEIGHT_URL = "https://webportal.bangkok.go.th/public/bangkokyai/page/sub/1492";
export const ARUN_ARCHITECTURE_URL = "https://whc.unesco.org/en/tentativelists/6821/";
export const ARUN_SURFACE_CHANGE = "atlas:arun-surface";

// Verified in the current z17 atlas PMTiles: only the central prang has a
// stable name, and its 14 m value is a generic render height. The four
// unnamed ways have no stable ID in this archive. Do not mask them or any
// nearby buildings with a radius. Revisit when archives ship stable way IDs.
export function arunFallbackFilter(base, drawn) {
  if (!drawn) return base;
  const keep = ["!", ["all",
    ["==", ["get", "name"], "พระปรางค์วัดอรุณ"],
    ["==", ["get", "building"], "temple"],
    ["==", ["get", "render_height"], 14],
  ]];
  return base ? ["all", base, keep] : keep;
}

const radians = Math.PI / 180;
const mercatorY = lat => Math.asinh(Math.tan(lat * radians));
const scale = 6371008.8 * Math.cos(ARUN_CENTER[1] * radians);

// Same spherical Mercator as MapLibre. Local axes: east, up, south.
export function arunLocalPoint([lng, lat]) {
  return [
    (lng - ARUN_CENTER[0]) * radians * scale,
    (mercatorY(ARUN_CENTER[1]) - mercatorY(lat)) * scale,
  ];
}
